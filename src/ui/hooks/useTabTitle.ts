import { useEffect } from 'react';
import { BASE_TITLE, resolveTabTitle } from '@/domain/tabTitle';
import type { TimerStatus } from '@/domain/timer';

/** Mirrors the running countdown in document.title; restores it on unmount. */
export function useTabTitle(status: TimerStatus, remainingSeconds: number): void {
  const title = resolveTabTitle(status, remainingSeconds);

  useEffect(() => {
    document.title = title;
  }, [title]);

  useEffect(() => {
    return () => {
      document.title = BASE_TITLE;
    };
  }, []);
}
