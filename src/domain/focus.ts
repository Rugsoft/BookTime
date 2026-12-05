import type { TimerStatus } from './timer';

export interface WakeLockContext {
  status: TimerStatus;
  focusMode: boolean;
  wakeLockEnabled: boolean;
  supported: boolean;
  documentHidden: boolean;
}

export function shouldHoldWakeLock(context: WakeLockContext): boolean {
  return (
    context.supported &&
    context.wakeLockEnabled &&
    context.focusMode &&
    context.status === 'running' &&
    !context.documentHidden
  );
}

export function shouldAutoExitFocusMode(
  previousStatus: TimerStatus,
  nextStatus: TimerStatus,
): boolean {
  const wasActive = previousStatus === 'running' || previousStatus === 'paused';
  const hasEnded = nextStatus === 'idle' || nextStatus === 'completed';
  return wasActive && hasEnded;
}
