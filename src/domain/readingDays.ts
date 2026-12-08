/** 0 = Sunday … 6 = Saturday, matching `Date#getDay()`. */
export const ALL_READING_DAYS = [0, 1, 2, 3, 4, 5, 6] as const;

/** Keeps real weekdays only, sorted and deduplicated. */
export function normalizeReadingDays(days: readonly unknown[]): number[] {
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
 * Picks the schedule a book should use: its own when it has valid days,
 * otherwise the global one. `undefined` means "read every day", which the
 * planner already treats as the full week.
 */
export function resolveReadingDays(
  bookDays: readonly number[] | undefined,
  globalDays: readonly number[],
): number[] | undefined {
  const book = normalizeReadingDays(bookDays ?? []);
  if (book.length > 0) return book;

  const global = normalizeReadingDays(globalDays);
  return global.length > 0 ? global : undefined;
}
