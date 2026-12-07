export const GOOGLE_BOOKS_KEY_STORAGE_KEY = 'booktime.googleBooksApiKey';

function deviceStorage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** Reads the key the user saved on this device. It is never part of the bundle. */
export function loadGoogleBooksApiKey(): string | undefined {
  try {
    return (
      deviceStorage()?.getItem(GOOGLE_BOOKS_KEY_STORAGE_KEY)?.trim() || undefined
    );
  } catch {
    return undefined;
  }
}

/**
 * Saves the key only in this browser. An empty value removes it.
 * Returns false when device storage refuses access (private mode, quota).
 */
export function saveGoogleBooksApiKey(value: string): boolean {
  const trimmed = value.trim();

  try {
    const storage = deviceStorage();
    if (!storage) return false;

    if (trimmed) {
      storage.setItem(GOOGLE_BOOKS_KEY_STORAGE_KEY, trimmed);
    } else {
      storage.removeItem(GOOGLE_BOOKS_KEY_STORAGE_KEY);
    }
    return true;
  } catch {
    return false;
  }
}
