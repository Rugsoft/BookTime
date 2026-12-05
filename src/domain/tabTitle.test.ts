import { describe, expect, it } from 'vitest';
import { BASE_TITLE, formatTabTitle, resolveTabTitle } from './tabTitle';

describe('formatTabTitle', () => {
  it('formats the remaining time as MM:SS · BookTime', () => {
    expect(formatTabTitle(0)).toBe('00:00 · BookTime');
    expect(formatTabTitle(65)).toBe('01:05 · BookTime');
  });

  it('uses H:MM:SS for sessions longer than an hour', () => {
    expect(formatTabTitle(3661)).toBe('1:01:01 · BookTime');
  });
});

describe('resolveTabTitle', () => {
  it('shows the countdown only while the timer is running', () => {
    expect(resolveTabTitle('running', 125)).toBe('02:05 · BookTime');
  });

  it('falls back to the base title when idle, paused or completed', () => {
    expect(BASE_TITLE).toBe('BookTime');
    expect(resolveTabTitle('idle', 125)).toBe(BASE_TITLE);
    expect(resolveTabTitle('paused', 125)).toBe(BASE_TITLE);
    expect(resolveTabTitle('completed', 0)).toBe(BASE_TITLE);
  });
});
