import type { GenreId } from '@/domain/models';
import { loadGoogleBooksApiKey } from './googleBooksKey';

export interface BookSearchResult {
  key: string;
  title: string;
  author: string;
  coverUrl?: string;
  genre: GenreId;
  firstPublishYear?: number;
}

interface OpenLibraryDoc {
  key: string;
  title: string;
  author_name?: string[];
  cover_i?: number;
  subject?: string[];
  first_publish_year?: number;
}

interface OpenLibraryResponse {
  docs?: OpenLibraryDoc[];
}

interface GoogleVolumeInfo {
  title?: string;
  subtitle?: string;
  authors?: string[];
  imageLinks?: { thumbnail?: string; smallThumbnail?: string };
  categories?: string[];
  publishedDate?: string;
}

export interface GoogleVolume {
  id: string;
  volumeInfo?: GoogleVolumeInfo;
}

export const MAX_RESULTS = 6;

export function inferGenreFromSubjects(subjects: string[] = []): GenreId {
  const joined = subjects.join(' ').toLowerCase();

  if (/\b(fantasy|fantas[ií]a|magic|dragons?|wizards?|epic fantasy)\b/.test(joined)) {
    return 'fantasia';
  }
  if (/\b(science fiction|sci-fi|space|cyberpunk|dystopia|aliens?|time travel)\b/.test(joined)) {
    return 'scifi';
  }
  if (/\b(horror|terror|ghosts?|haunted|vampires?|gothic|supernatural)\b/.test(joined)) {
    return 'terror';
  }
  if (/\b(mystery|misterio|detective|thriller|crime|suspense|murder|noir)\b/.test(joined)) {
    return 'misterio';
  }
  if (/\b(romance|love stories|romantic)\b/.test(joined)) {
    return 'romance';
  }
  if (/\b(historical|history|hist[oó]ric[oa]|world war|ancient|biography)\b/.test(joined)) {
    return 'historico';
  }
  if (/\b(nonfiction|non-fiction|self-help|psychology|philosophy|science|essay|business)\b/.test(joined)) {
    return 'no-ficcion';
  }

  return 'general';
}

export function mapGoogleVolume(volume: GoogleVolume): BookSearchResult | null {
  const info = volume.volumeInfo;
  const title = info?.title?.trim();
  if (!title) return null;

  const subtitle = info?.subtitle?.trim();
  const coverUrl = info?.imageLinks?.thumbnail ?? info?.imageLinks?.smallThumbnail;
  const publishedYear = info?.publishedDate?.match(/^(\d{4})/);
  const author = info?.authors?.[0]?.trim();

  return {
    key: `google:${volume.id}`,
    title: subtitle ? `${title}: ${subtitle}` : title,
    author: author || 'Autor desconocido',
    ...(coverUrl ? { coverUrl: coverUrl.replace(/^http:\/\//i, 'https://') } : {}),
    genre: inferGenreFromSubjects(info?.categories),
    ...(publishedYear ? { firstPublishYear: Number(publishedYear[1]) } : {}),
  };
}

/** Lowercases and strips accents/punctuation so editions can be matched. */
export function normalizeForMatch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function matchKey(result: BookSearchResult): string {
  return `${normalizeForMatch(result.title)}|${normalizeForMatch(result.author)}`;
}

/**
 * Merges the primary catalogue with the fallback one: primary results keep
 * their order, duplicates (same title + author) are collapsed, a missing
 * cover is filled from the duplicate, and the list is capped at MAX_RESULTS.
 */
export function mergeSearchResults(
  primary: BookSearchResult[],
  secondary: BookSearchResult[],
): BookSearchResult[] {
  const merged: BookSearchResult[] = [];
  const indexByKey = new Map<string, number>();

  for (const candidate of [...primary, ...secondary]) {
    const key = matchKey(candidate);
    const existingIndex = indexByKey.get(key);

    if (existingIndex === undefined) {
      if (merged.length >= MAX_RESULTS) continue;
      indexByKey.set(key, merged.length);
      merged.push(candidate);
      continue;
    }

    const existing = merged[existingIndex];
    if (!existing.coverUrl && candidate.coverUrl) {
      merged[existingIndex] = { ...existing, coverUrl: candidate.coverUrl };
    }
  }

  return merged;
}

interface GoogleBooksResponse {
  items?: GoogleVolume[];
}

const OPEN_LIBRARY_ENDPOINT = 'https://openlibrary.org/search.json';
const GOOGLE_BOOKS_ENDPOINT = 'https://www.googleapis.com/books/v1/volumes';
const MIN_RESULTS_WITHOUT_FALLBACK = 3;

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

async function fetchOpenLibrary(
  query: string,
  signal?: AbortSignal,
): Promise<BookSearchResult[]> {
  const params = new URLSearchParams({
    q: query,
    limit: String(MAX_RESULTS),
    fields: 'key,title,author_name,cover_i,subject,first_publish_year',
  });

  const response = await fetch(
    `${OPEN_LIBRARY_ENDPOINT}?${params.toString()}`,
    { signal },
  );

  if (!response.ok) {
    throw new Error(`Open Library search failed (${response.status})`);
  }

  const data = (await response.json()) as OpenLibraryResponse;
  const docs = data.docs ?? [];

  return docs.map((doc) => ({
    key: doc.key,
    title: doc.title,
    author: doc.author_name?.[0] ?? 'Autor desconocido',
    coverUrl: doc.cover_i
      ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
      : undefined,
    genre: inferGenreFromSubjects(doc.subject),
    firstPublishYear: doc.first_publish_year,
  }));
}

export interface GoogleBooksRequestOptions {
  signal?: AbortSignal;
  apiKey?: string;
}

export async function fetchGoogleBooks(
  query: string,
  options: GoogleBooksRequestOptions = {},
): Promise<BookSearchResult[]> {
  const { signal, apiKey = loadGoogleBooksApiKey() } = options;

  const params = new URLSearchParams({
    q: query,
    maxResults: String(MAX_RESULTS),
    printType: 'books',
  });

  if (apiKey) {
    params.set('key', apiKey);
  }

  const response = await fetch(
    `${GOOGLE_BOOKS_ENDPOINT}?${params.toString()}`,
    { signal },
  );

  if (!response.ok) {
    throw new Error(`Google Books search failed (${response.status})`);
  }

  const data = (await response.json()) as GoogleBooksResponse;

  return (data.items ?? [])
    .map((item) => mapGoogleVolume(item))
    .filter((item): item is BookSearchResult => item !== null);
}

/**
 * Searches Open Library and only asks Google Books when the primary
 * catalogue is thin or cover-less. A Google failure never breaks the
 * search: the Open Library results are returned as they are.
 */
export async function searchBooksOnline(
  query: string,
  signal?: AbortSignal,
): Promise<BookSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  let primary: BookSearchResult[] = [];
  let primaryError: unknown;

  try {
    primary = await fetchOpenLibrary(trimmed, signal);
  } catch (error) {
    if (isAbortError(error)) throw error;
    primaryError = error;
  }

  const needsFallback =
    primary.length < MIN_RESULTS_WITHOUT_FALLBACK ||
    !primary.some((item) => item.coverUrl !== undefined);

  if (!primaryError && !needsFallback) {
    return primary;
  }

  try {
    const secondary = await fetchGoogleBooks(trimmed, { signal });
    const merged = mergeSearchResults(primary, secondary);
    if (merged.length > 0) return merged;
  } catch (error) {
    if (isAbortError(error)) throw error;
  }

  if (primaryError) throw primaryError;
  return primary;
}
