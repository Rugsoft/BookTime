import { afterEach, describe, expect, it, vi } from 'vitest';
import { ALL_READING_DAYS } from '@/domain/readingDays';
import {
  readReadingDaysPreference,
  saveReadingDaysPreference,
} from './readingSchedule';

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));

  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => data.get(key) ?? null,
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  } as Storage;
}

describe('reading days preference', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('defaults to every day when nothing is stored', () => {
    vi.stubGlobal('window', { localStorage: fakeStorage() });

    expect(readReadingDaysPreference()).toEqual([...ALL_READING_DAYS]);
  });

  it('falls back to every day when the stored value is not a list', () => {
    vi.stubGlobal('window', {
      localStorage: fakeStorage({ 'booktime:readingDays': 'oops' }),
    });

    expect(readReadingDaysPreference()).toEqual([...ALL_READING_DAYS]);
  });

  it('saves weekdays sorted and deduplicated', () => {
    const storage = fakeStorage();
    vi.stubGlobal('window', { localStorage: storage });

    expect(saveReadingDaysPreference([5, 1, 5, 3])).toBe(true);
    expect(readReadingDaysPreference()).toEqual([1, 3, 5]);
    expect(storage.getItem('booktime:readingDays')).toBe('[1,3,5]');
  });

  it('drops out-of-range and non-integer values', () => {
    const storage = fakeStorage();
    vi.stubGlobal('window', { localStorage: storage });

    saveReadingDaysPreference([1, 9, -2, 3.5, 2]);

    expect(readReadingDaysPreference()).toEqual([1, 2]);
  });

  it('never stores an empty schedule', () => {
    const storage = fakeStorage({
      'booktime:readingDays': '[1,2,3,4,5]',
    });
    vi.stubGlobal('window', { localStorage: storage });

    expect(saveReadingDaysPreference([])).toBe(false);
    expect(readReadingDaysPreference()).toEqual([1, 2, 3, 4, 5]);
  });

  it('reports failure when device storage rejects access', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem() {
          throw new Error('denied');
        },
        setItem() {
          throw new Error('denied');
        },
      },
    });

    expect(readReadingDaysPreference()).toEqual([...ALL_READING_DAYS]);
    expect(saveReadingDaysPreference([1])).toBe(false);
  });
});
