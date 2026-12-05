import { formatCountdown } from './planner';
import type { TimerStatus } from './timer';

export const BASE_TITLE = 'BookTime';

export function formatTabTitle(remainingSeconds: number): string {
  return `${formatCountdown(remainingSeconds)} · ${BASE_TITLE}`;
}

/** Countdown in the tab title only while running; base title otherwise. */
export function resolveTabTitle(
  status: TimerStatus,
  remainingSeconds: number,
): string {
  return status === 'running' ? formatTabTitle(remainingSeconds) : BASE_TITLE;
}
