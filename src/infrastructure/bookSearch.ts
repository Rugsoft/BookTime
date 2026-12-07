import type { GenreId } from '@/domain/models';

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

export async function searchBooksOnline(
  query: string,
  signal?: AbortSignal,
): Promise<BookSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const params = new URLSearchParams({
    q: trimmed,
    limit: '6',
    fields: 'key,title,author_name,cover_i,subject,first_publish_year',
  });

  const response = await fetch(
    `https://openlibrary.org/search.json?${params.toString()}`,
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
