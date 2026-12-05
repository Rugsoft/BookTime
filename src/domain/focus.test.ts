import { describe, expect, it } from 'vitest';
import {
  shouldAutoExitFocusMode,
  shouldHoldWakeLock,
  type WakeLockContext,
} from './focus';

const baseContext: WakeLockContext = {
  status: 'running',
  focusMode: true,
  wakeLockEnabled: true,
  supported: true,
  documentHidden: false,
};

describe('focus mode wake lock decisions', () => {
  it('holds the wake lock only while running in focus mode with a visible tab', () => {
    expect(shouldHoldWakeLock(baseContext)).toBe(true);
    expect(shouldHoldWakeLock({ ...baseContext, status: 'idle' })).toBe(false);
    expect(shouldHoldWakeLock({ ...baseContext, status: 'paused' })).toBe(false);
    expect(shouldHoldWakeLock({ ...baseContext, status: 'completed' })).toBe(
      false,
    );
    expect(shouldHoldWakeLock({ ...baseContext, documentHidden: true })).toBe(
      false,
    );
    expect(shouldHoldWakeLock({ ...baseContext, focusMode: false })).toBe(false);
    expect(shouldHoldWakeLock({ ...baseContext, wakeLockEnabled: false })).toBe(
      false,
    );
    expect(shouldHoldWakeLock({ ...baseContext, supported: false })).toBe(false);
  });

  it('only auto-exits focus mode when an active session ends', () => {
    expect(shouldAutoExitFocusMode('running', 'idle')).toBe(true);
    expect(shouldAutoExitFocusMode('running', 'completed')).toBe(true);
    expect(shouldAutoExitFocusMode('paused', 'idle')).toBe(true);
    expect(shouldAutoExitFocusMode('paused', 'completed')).toBe(true);

    expect(shouldAutoExitFocusMode('idle', 'running')).toBe(false);
    expect(shouldAutoExitFocusMode('running', 'paused')).toBe(false);
    expect(shouldAutoExitFocusMode('paused', 'running')).toBe(false);
    expect(shouldAutoExitFocusMode('completed', 'idle')).toBe(false);
    expect(shouldAutoExitFocusMode('idle', 'idle')).toBe(false);
  });
});
