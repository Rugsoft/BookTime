import { create } from 'zustand';
import {
  readReadingDaysPreference,
  saveReadingDaysPreference,
} from '@/infrastructure/readingSchedule';

interface ReadingScheduleState {
  activeWeekdays: number[];
  toggleWeekday: (day: number) => void;
}

export const useReadingScheduleStore = create<ReadingScheduleState>(
  (set, get) => ({
    activeWeekdays: readReadingDaysPreference(),

    toggleWeekday: (day) => {
      const current = get().activeWeekdays;
      const next = current.includes(day)
        ? current.filter((value) => value !== day)
        : [...current, day].sort((a, b) => a - b);

      // Keep at least one reading day, or the daily goal has no days to use.
      if (next.length === 0) return;

      saveReadingDaysPreference(next);
      set({ activeWeekdays: next });
    },
  }),
);
