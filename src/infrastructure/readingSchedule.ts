const READING_DAYS_PREF_KEY = 'booktime:readingDays';

/** 0 = Sunday … 6 = Saturday, matching `Date#getDay()`. */
export const ALL_READING_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

function defaultDays(): number[] {
  return [...ALL_READING_DAYS];
}

function normalizeReadingDays(days: readonly unknown[]): number[] {
  const unique = new Set<number>();

  for (const day of days) {
    if (
      typeof day === 'number' &&
      Number.isInteger(day) &&
      day >= 0 &&
      day <= 6
    ) {
      unique.add(day);
    }
  }

  return Array.from(unique).sort((a, b) => a - b);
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
