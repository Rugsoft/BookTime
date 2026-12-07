import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GOOGLE_BOOKS_KEY_STORAGE_KEY,
  loadGoogleBooksApiKey,
  saveGoogleBooksApiKey,
} from './googleBooksKey';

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

describe('googleBooksApiKey storage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns undefined when nothing is stored', () => {
    vi.stubGlobal('localStorage', fakeStorage());

    expect(loadGoogleBooksApiKey()).toBeUndefined();
  });

  it('saves a trimmed key and loads it back', () => {
    const storage = fakeStorage();
    vi.stubGlobal('localStorage', storage);

    expect(saveGoogleBooksApiKey('  AIzaSyTest  ')).toBe(true);
    expect(storage.getItem(GOOGLE_BOOKS_KEY_STORAGE_KEY)).toBe('AIzaSyTest');
    expect(loadGoogleBooksApiKey()).toBe('AIzaSyTest');
  });

  it('removes the key when saving an empty value', () => {
    const storage = fakeStorage({
      [GOOGLE_BOOKS_KEY_STORAGE_KEY]: 'AIzaSyTest',
    });
    vi.stubGlobal('localStorage', storage);

    expect(saveGoogleBooksApiKey('   ')).toBe(true);
    expect(loadGoogleBooksApiKey()).toBeUndefined();
  });

  it('reports failure when the device storage rejects access', () => {
    vi.stubGlobal('localStorage', {
      getItem() {
        throw new Error('denied');
      },
      setItem() {
        throw new Error('denied');
      },
      removeItem() {
        throw new Error('denied');
      },
    });

    expect(saveGoogleBooksApiKey('AIzaSyTest')).toBe(false);
    expect(loadGoogleBooksApiKey()).toBeUndefined();
  });
});
