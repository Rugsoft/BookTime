const WAKE_LOCK_PREF_KEY = 'booktime:wakeLock';
export const DEFAULT_WAKE_LOCK_ENABLED = true;

export type WakeLockOutcome =
  | 'acquired'
  | 'unsupported'
  | 'denied'
  | 'released';

let sentinel: WakeLockSentinel | null = null;
let pendingRequest: Promise<WakeLockOutcome> | null = null;
let pendingGeneration = 0;
let generation = 0;

export function isWakeLockSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    Boolean(navigator.wakeLock)
  );
}

export function readWakeLockPreference(): boolean {
  if (typeof window === 'undefined') return DEFAULT_WAKE_LOCK_ENABLED;
  const raw = window.localStorage.getItem(WAKE_LOCK_PREF_KEY);
  if (raw === null) return DEFAULT_WAKE_LOCK_ENABLED;
  return raw === 'true';
}

export function saveWakeLockPreference(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(WAKE_LOCK_PREF_KEY, String(enabled));
}

export function isScreenWakeLockHeld(): boolean {
  return sentinel !== null && !sentinel.released;
}

/**
 * Requests a screen wake lock, reusing the current sentinel when possible.
 * Never throws: unsupported or rejected requests resolve to a plain outcome.
 */
export async function acquireScreenWakeLock(): Promise<WakeLockOutcome> {
  if (!isWakeLockSupported()) return 'unsupported';
  if (isScreenWakeLockHeld()) return 'acquired';

  if (pendingRequest) {
    if (pendingGeneration === generation) return pendingRequest;
    // A release happened while the request was in flight; wait for it to
    // settle (the stale sentinel is released below) and request again.
    await pendingRequest.catch(() => {});
  }

  const requestedGeneration = generation;
  pendingGeneration = requestedGeneration;

  const request = (async (): Promise<WakeLockOutcome> => {
    try {
      const next = await navigator.wakeLock.request('screen');

      if (requestedGeneration !== generation) {
        void next.release().catch(() => {});
        return 'released';
      }

      sentinel = next;
      next.addEventListener('release', () => {
        if (sentinel === next) {
          sentinel = null;
        }
      });
      return 'acquired';
    } catch {
      return 'denied';
    }
  })();

  pendingRequest = request;

  try {
    return await request;
  } finally {
    if (pendingRequest === request) {
      pendingRequest = null;
    }
  }
}

export async function releaseScreenWakeLock(): Promise<void> {
  generation += 1;
  const current = sentinel;
  sentinel = null;
  if (!current) return;

  try {
    if (!current.released) {
      await current.release();
    }
  } catch {
    // The browser may have already released it (tab hidden, battery saver…).
  }
}
