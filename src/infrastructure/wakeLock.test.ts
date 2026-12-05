import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WAKE_LOCK_ENABLED,
  acquireScreenWakeLock,
  isScreenWakeLockHeld,
  isWakeLockSupported,
  readWakeLockPreference,
  releaseScreenWakeLock,
} from './wakeLock';

describe('wakeLock', () => {
  it('defaults to enabled when storage is unavailable', () => {
    expect(DEFAULT_WAKE_LOCK_ENABLED).toBe(true);
    expect(readWakeLockPreference()).toBe(true);
  });

  it('degrades gracefully without the Screen Wake Lock API', async () => {
    expect(isWakeLockSupported()).toBe(false);
    await expect(acquireScreenWakeLock()).resolves.toBe('unsupported');
    expect(isScreenWakeLockHeld()).toBe(false);
    await expect(releaseScreenWakeLock()).resolves.toBeUndefined();
  });
});
