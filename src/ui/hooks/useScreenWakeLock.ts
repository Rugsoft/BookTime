import { useEffect, useState } from 'react';
import { shouldHoldWakeLock } from '@/domain/focus';
import type { TimerStatus } from '@/domain/timer';
import {
  acquireScreenWakeLock,
  isWakeLockSupported,
  releaseScreenWakeLock,
} from '@/infrastructure/wakeLock';

export type ScreenWakeLockState = 'unsupported' | 'idle' | 'held' | 'denied';

export function useScreenWakeLock(
  status: TimerStatus,
  focusMode: boolean,
  wakeLockEnabled: boolean,
): ScreenWakeLockState {
  const [state, setState] = useState<ScreenWakeLockState>(() =>
    isWakeLockSupported() ? 'idle' : 'unsupported',
  );

  useEffect(() => {
    const supported = isWakeLockSupported();
    if (!supported) {
      setState('unsupported');
      return;
    }

    let disposed = false;

    async function syncWakeLock() {
      const shouldHold = shouldHoldWakeLock({
        status,
        focusMode,
        wakeLockEnabled,
        supported,
        documentHidden: document.visibilityState === 'hidden',
      });

      if (!shouldHold) {
        await releaseScreenWakeLock();
        if (!disposed) setState('idle');
        return;
      }

      const outcome = await acquireScreenWakeLock();
      if (disposed) return;

      if (outcome === 'acquired') {
        setState('held');
      } else if (outcome === 'denied') {
        setState('denied');
      } else if (outcome === 'unsupported') {
        setState('unsupported');
      } else {
        setState('idle');
      }
    }

    void syncWakeLock();

    const onVisibilityChange = () => {
      void syncWakeLock();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      void releaseScreenWakeLock();
    };
  }, [status, focusMode, wakeLockEnabled]);

  return state;
}
