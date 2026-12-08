import { describe, expect, it } from 'vitest';
import {
  ALL_READING_DAYS,
  normalizeReadingDays,
  resolveReadingDays,
} from './readingDays';

describe('normalizeReadingDays', () => {
  it('keeps real weekdays, sorted and deduplicated', () => {
    expect(normalizeReadingDays([5, 1, 1, 9, 2, '3', 2.5])).toEqual([1, 2, 5]);
  });

  it('returns an empty list when nothing valid remains', () => {
    expect(normalizeReadingDays([7, -1, 'mon'])).toEqual([]);
  });
});

describe('resolveReadingDays', () => {
  it('uses the book schedule when it has days', () => {
    expect(resolveReadingDays([0, 6], [1, 2, 3])).toEqual([0, 6]);
  });

  it('falls back to the global schedule without an override', () => {
    expect(resolveReadingDays(undefined, [1, 2, 3])).toEqual([1, 2, 3]);
  });

  it('falls back to the global schedule when the override is empty or invalid', () => {
    expect(resolveReadingDays([], [1, 2])).toEqual([1, 2]);
    expect(resolveReadingDays([9], [1, 2])).toEqual([1, 2]);
  });

  it('returns undefined when neither schedule has a valid day', () => {
    expect(resolveReadingDays(undefined, [])).toBeUndefined();
  });

  it('keeps the week in Date#getDay() order', () => {
    expect(ALL_READING_DAYS).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
});
