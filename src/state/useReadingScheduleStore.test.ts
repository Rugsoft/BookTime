import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useReadingScheduleStore } from './useReadingScheduleStore';

function fakeStorage(): Storage {
  const data = new Map<string, string>();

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

describe('useReadingScheduleStore', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = fakeStorage();
    vi.stubGlobal('window', { localStorage: storage });
    useReadingScheduleStore.setState({
      activeWeekdays: [0, 1, 2, 3, 4, 5, 6],
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('turns a reading day off and persists the result', () => {
    useReadingScheduleStore.getState().toggleWeekday(0);

    expect(useReadingScheduleStore.getState().activeWeekdays).toEqual([
      1, 2, 3, 4, 5, 6,
    ]);
    expect(storage.getItem('booktime:readingDays')).toBe('[1,2,3,4,5,6]');
  });

  it('turns a rest day back on, keeping the list sorted', () => {
    useReadingScheduleStore.setState({ activeWeekdays: [1, 2, 3, 4, 5, 6] });

    useReadingScheduleStore.getState().toggleWeekday(0);

    expect(useReadingScheduleStore.getState().activeWeekdays).toEqual([
      0, 1, 2, 3, 4, 5, 6,
    ]);
  });

  it('refuses to leave the reader with no reading days', () => {
    useReadingScheduleStore.setState({ activeWeekdays: [3] });

    useReadingScheduleStore.getState().toggleWeekday(3);

    expect(useReadingScheduleStore.getState().activeWeekdays).toEqual([3]);
    expect(storage.getItem('booktime:readingDays')).toBeNull();
  });
});
