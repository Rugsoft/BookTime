import {
  ALL_READING_DAYS,
  normalizeReadingDays,
} from '@/domain/readingDays';

const READING_DAYS_PREF_KEY = 'booktime:readingDays';

function defaultDays(): number[] {
  return [...ALL_READING_DAYS];
}

/**
 * Reads the weekdays the reader intends to read. Every day is the default,
 * so an untouched install keeps the previous calendar-day behaviour.
 */
export function readReadingDaysPreference(): number[] {
  if (typeof window === 'undefined') return defaultDays();

  try {
    const raw = window.localStorage.getItem(READING_DAYS_PREF_KEY);
    if (raw === null) return defaultDays();

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return defaultDays();

    const days = normalizeReadingDays(parsed);
    return days.length > 0 ? days : defaultDays();
  } catch {
    return defaultDays();
  }
}

/**
 * Saves the schedule on this device. An empty list is refused: a reader with
 * no reading days could never meet a goal. Returns false when it was refused
 * or storage rejected the write.
 */
export function saveReadingDaysPreference(days: readonly number[]): boolean {
  if (typeof window === 'undefined') return false;

  const normalized = normalizeReadingDays(days);
  if (normalized.length === 0) return false;

  try {
    window.localStorage.setItem(
      READING_DAYS_PREF_KEY,
      JSON.stringify(normalized),
    );
    return true;
  } catch {
    return false;
  }
}
