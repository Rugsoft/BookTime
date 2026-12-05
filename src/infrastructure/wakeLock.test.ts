import { afterEach, describe, expect, it, vi } from 'vitest';

type WakeLockModule = typeof import('./wakeLock');

class FakeWakeLockSentinel extends EventTarget {
  released = false;
  readonly type = 'screen';
  releaseCalls = 0;

  async release(): Promise<void> {
    this.releaseCalls += 1;
    if (this.released) return;
    this.released = true;
    this.dispatchEvent(new Event('release'));
  }

  simulateSystemRelease(): void {
    if (this.released) return;
    this.released = true;
    this.dispatchEvent(new Event('release'));
  }
}

function installFakeWakeLockApi() {
  const sentinels: FakeWakeLockSentinel[] = [];
  const request = vi.fn(async () => {
    const sentinel = new FakeWakeLockSentinel();
    sentinels.push(sentinel);
    return sentinel;
  });

  vi.stubGlobal('navigator', { wakeLock: { request } });

  return { request, sentinels };
}

async function loadWakeLock(): Promise<WakeLockModule> {
  vi.resetModules();
  return import('./wakeLock');
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('wakeLock with a simulated navigator', () => {
  it('acquires a single screen lock for concurrent and repeated requests', async () => {
    const { request, sentinels } = installFakeWakeLockApi();
    const wakeLock = await loadWakeLock();

    const [first, second] = await Promise.all([
      wakeLock.acquireScreenWakeLock(),
      wakeLock.acquireScreenWakeLock(),
    ]);

    expect(first).toBe('acquired');
    expect(second).toBe('acquired');
    expect(request).toHaveBeenCalledTimes(1);
    expect(sentinels).toHaveLength(1);

    await expect(wakeLock.acquireScreenWakeLock()).resolves.toBe('acquired');
    expect(request).toHaveBeenCalledTimes(1);
    expect(wakeLock.isScreenWakeLockHeld()).toBe(true);
  });

  it('releases the held lock when the app releases it on pause or a hidden tab', async () => {
    const { sentinels } = installFakeWakeLockApi();
    const wakeLock = await loadWakeLock();

    await wakeLock.acquireScreenWakeLock();
    const sentinel = sentinels[0];

    await wakeLock.releaseScreenWakeLock(); // pause
    await wakeLock.releaseScreenWakeLock(); // visibilitychange while already released

    expect(sentinel.releaseCalls).toBe(1);
    expect(sentinel.released).toBe(true);
    expect(wakeLock.isScreenWakeLockHeld()).toBe(false);
  });

  it('acquires a fresh sentinel after a release', async () => {
    const { request, sentinels } = installFakeWakeLockApi();
    const wakeLock = await loadWakeLock();

    await wakeLock.acquireScreenWakeLock();
    await wakeLock.releaseScreenWakeLock();
    await expect(wakeLock.acquireScreenWakeLock()).resolves.toBe('acquired');

    expect(request).toHaveBeenCalledTimes(2);
    expect(sentinels).toHaveLength(2);
    expect(wakeLock.isScreenWakeLockHeld()).toBe(true);
  });

  it('forgets the sentinel when the browser fires its release event', async () => {
    const { request, sentinels } = installFakeWakeLockApi();
    const wakeLock = await loadWakeLock();

    await wakeLock.acquireScreenWakeLock();
    sentinels[0].simulateSystemRelease();

    expect(wakeLock.isScreenWakeLockHeld()).toBe(false);

    await expect(wakeLock.acquireScreenWakeLock()).resolves.toBe('acquired');
    expect(request).toHaveBeenCalledTimes(2);
  });
});

describe('wakeLock without the Screen Wake Lock API', () => {
  it('defaults to enabled when storage is unavailable', async () => {
    const wakeLock = await loadWakeLock();

    expect(wakeLock.DEFAULT_WAKE_LOCK_ENABLED).toBe(true);
    expect(wakeLock.readWakeLockPreference()).toBe(true);
  });

  it('degrades gracefully when the API is missing', async () => {
    const wakeLock = await loadWakeLock();

    expect(wakeLock.isWakeLockSupported()).toBe(false);
    await expect(wakeLock.acquireScreenWakeLock()).resolves.toBe('unsupported');
    expect(wakeLock.isScreenWakeLockHeld()).toBe(false);
    await expect(wakeLock.releaseScreenWakeLock()).resolves.toBeUndefined();
  });
});
