import { create } from 'zustand';
import {
  readWakeLockPreference,
  saveWakeLockPreference,
} from '@/infrastructure/wakeLock';

interface FocusModeState {
  focusMode: boolean;
  wakeLockEnabled: boolean;
  enterFocusMode: () => void;
  exitFocusMode: () => void;
  toggleFocusMode: () => void;
  setWakeLockEnabled: (enabled: boolean) => void;
}

export const useFocusModeStore = create<FocusModeState>((set, get) => ({
  // Ephemeral on purpose: a reload returns to the normal chrome so the user
  // cannot get stuck in a layout without navigation.
  focusMode: false,
  wakeLockEnabled: readWakeLockPreference(),

  enterFocusMode: () => set({ focusMode: true }),
  exitFocusMode: () => set({ focusMode: false }),
  toggleFocusMode: () => set({ focusMode: !get().focusMode }),

  setWakeLockEnabled: (enabled) => {
    saveWakeLockPreference(enabled);
    set({ wakeLockEnabled: enabled });
  },
}));
