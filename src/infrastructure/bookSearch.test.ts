import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fetchGoogleBooks,
  inferGenreFromSubjects,
  mapGoogleVolume,
  mergeSearchResults,
  searchBooksOnline,
  type BookSearchResult,
} from './bookSearch';

function result(overrides: Partial<BookSearchResult> = {}): BookSearchResult {
  return {
    key: 'ol:1',
    title: 'Título',
    author: 'Autor',
    genre: 'general',
    ...overrides,
  };
}

function jsonResponse(body: unknown, ok = true): Response {
  return {
    ok,
    status: ok ? 200 : 500,
    json: async () => body,
  } as unknown as Response;
}

function stubFetch(
  handler: (url: string, init?: RequestInit) => Response | Promise<Response>,
) {
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) =>
      handler(String(input), init),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function openLibraryDoc(index: number, withCover = true) {
  return {
    key: `/works/ol${index}w`,
    title: `Libro ${index}`,
    author_name: ['Autora'],
    subject: ['Fiction'],
    ...(withCover ? { cover_i: 1000 + index } : {}),
  };
}

describe('inferGenreFromSubjects', () => {
  it('maps Open Library subjects to BookTime genres', () => {
    expect(inferGenreFromSubjects(['Epic fantasy', 'Magic'])).toBe('fantasia');
    expect(inferGenreFromSubjects(['Science fiction', 'Space opera'])).toBe('scifi');
    expect(inferGenreFromSubjects(['Detective and mystery stories'])).toBe('misterio');
    expect(inferGenreFromSubjects(['Horror tales', 'Gothic fiction'])).toBe('terror');
    expect(inferGenreFromSubjects(['Historical fiction'])).toBe('historico');
    expect(inferGenreFromSubjects(['Unknown tag'])).toBe('general');
  });
});

describe('mapGoogleVolume', () => {
  it('maps a Google Books volume to a BookSearchResult', () => {
    expect(
      mapGoogleVolume({
        id: 'abc123',
        volumeInfo: {
          title: 'El nombre del viento',
          subtitle: 'Crónica del asesino de reyes',
          authors: ['Patrick Rothfuss'],
          imageLinks: {
            thumbnail:
              'http://books.google.com/books/content?id=abc&printsec=frontcover',
          },
          categories: ['Fiction / Fantasy / Epic'],
          publishedDate: '2009-05-05',
        },
      }),
    ).toEqual({
      key: 'google:abc123',
      title: 'El nombre del viento: Crónica del asesino de reyes',
      author: 'Patrick Rothfuss',
      coverUrl:
        'https://books.google.com/books/content?id=abc&printsec=frontcover',
      genre: 'fantasia',
      firstPublishYear: 2009,
    });
  });

  it('falls back when authors, cover, categories and date are missing', () => {
    expect(mapGoogleVolume({ id: 'x', volumeInfo: { title: 'Libro' } })).toEqual(
      {
        key: 'google:x',
        title: 'Libro',
        author: 'Autor desconocido',
        genre: 'general',
      },
    );
  });

  it('returns null when the volume has no title', () => {
    expect(mapGoogleVolume({ id: 'x', volumeInfo: {} })).toBeNull();
    expect(mapGoogleVolume({ id: 'y' })).toBeNull();
  });
});

describe('mergeSearchResults', () => {
  it('keeps primary results first and appends secondary ones', () => {
    const merged = mergeSearchResults(
      [result({ key: 'ol:1', title: 'Dune', author: 'Frank Herbert' })],
      [
        result({
          key: 'google:1',
          title: 'El problema de los tres cuerpos',
          author: 'Cixin Liu',
        }),
      ],
    );

    expect(merged.map((item) => item.key)).toEqual(['ol:1', 'google:1']);
  });

  it('drops duplicates ignoring case and accents', () => {
    const merged = mergeSearchResults(
      [
        result({
          key: 'ol:1',
          title: 'Cien años de soledad',
          author: 'Gabriel García Márquez',
        }),
      ],
      [
        result({
          key: 'google:1',
          title: 'CIEN ANOS DE SOLEDAD',
          author: 'gabriel garcia marquez',
        }),
      ],
    );

    expect(merged).toHaveLength(1);
    expect(merged[0].key).toBe('ol:1');
  });

  it('fills a missing cover from the duplicate', () => {
    const merged = mergeSearchResults(
      [result({ key: 'ol:1', title: 'Dune', author: 'Frank Herbert' })],
      [
        result({
          key: 'google:1',
          title: 'Dune',
          author: 'Frank Herbert',
          coverUrl: 'https://books.google.com/cover.jpg',
        }),
      ],
    );

    expect(merged).toHaveLength(1);
    expect(merged[0].coverUrl).toBe('https://books.google.com/cover.jpg');
  });

  it('caps the merged list at six results', () => {
    const many = Array.from({ length: 8 }, (_, index) =>
      result({ key: `google:${index}`, title: `Titulo ${index}` }),
    );

    expect(mergeSearchResults([], many)).toHaveLength(6);
  });
});

describe('fetchGoogleBooks', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('queries the volumes endpoint and maps the results', async () => {
    const fetchMock = stubFetch(() =>
      jsonResponse({
        items: [
          {
            id: 'g1',
            volumeInfo: { title: 'Dune', authors: ['Frank Herbert'] },
          },
        ],
      }),
    );

    const results = await fetchGoogleBooks('dune');

    expect(results).toEqual([
      {
        key: 'google:g1',
        title: 'Dune',
        author: 'Frank Herbert',
        genre: 'general',
      },
    ]);

    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(`${url.origin}${url.pathname}`).toBe(
      'https://www.googleapis.com/books/v1/volumes',
    );
    expect(url.searchParams.get('q')).toBe('dune');
    expect(url.searchParams.get('maxResults')).toBe('6');
    expect(url.searchParams.get('printType')).toBe('books');
  });

  it('returns an empty list when Google sends no items', async () => {
    stubFetch(() => jsonResponse({}));

    await expect(fetchGoogleBooks('dune')).resolves.toEqual([]);
  });

  it('throws when Google responds with an error status', async () => {
    stubFetch(() => jsonResponse({}, false));

    await expect(fetchGoogleBooks('dune')).rejects.toThrow(/Google Books/);
  });

  it('passes the abort signal to fetch', async () => {
    const fetchMock = stubFetch(() => jsonResponse({ items: [] }));
    const controller = new AbortController();

    await fetchGoogleBooks('dune', { signal: controller.signal });

    expect(fetchMock.mock.calls[0][1]?.signal).toBe(controller.signal);
  });

  it('sends the key as a query param when one is provided', async () => {
    const fetchMock = stubFetch(() => jsonResponse({ items: [] }));

    await fetchGoogleBooks('dune', { apiKey: 'AIzaSyTest' });

    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.get('key')).toBe('AIzaSyTest');
  });

  it('reads the key stored on the device by default', async () => {
    vi.stubGlobal('localStorage', {
      getItem: () => 'AIzaStored',
      setItem() {},
      removeItem() {},
    });
    const fetchMock = stubFetch(() => jsonResponse({ items: [] }));

    await fetchGoogleBooks('dune');

    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.get('key')).toBe('AIzaStored');
  });
});

describe('searchBooksOnline', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('does not call Google when Open Library already returns covers', async () => {
    const fetchMock = stubFetch((url) =>
      url.includes('openlibrary.org')
        ? jsonResponse({ docs: [1, 2, 3, 4].map((index) => openLibraryDoc(index)) })
        : jsonResponse({ items: [] }),
    );

    const results = await searchBooksOnline('libro');

    expect(results).toHaveLength(4);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to Google when Open Library has no matches', async () => {
    stubFetch((url) =>
      url.includes('openlibrary.org')
        ? jsonResponse({ docs: [] })
        : jsonResponse({
            items: [
              {
                id: 'g1',
                volumeInfo: { title: 'Dune', authors: ['Frank Herbert'] },
              },
            ],
          }),
    );

    const results = await searchBooksOnline('dune');

    expect(results.map((item) => item.key)).toEqual(['google:g1']);
  });

  it('asks Google for covers when Open Library results have none', async () => {
    const fetchMock = stubFetch((url) =>
      url.includes('openlibrary.org')
        ? jsonResponse({
            docs: [1, 2, 3, 4].map((index) => openLibraryDoc(index, false)),
          })
        : jsonResponse({
            items: [{ id: 'g1', volumeInfo: { title: 'Otro libro' } }],
          }),
    );

    const results = await searchBooksOnline('libro');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(results.map((item) => item.key)).toEqual([
      '/works/ol1w',
      '/works/ol2w',
      '/works/ol3w',
      '/works/ol4w',
      'google:g1',
    ]);
  });

  it('keeps Open Library results when Google fails', async () => {
    stubFetch((url) =>
      url.includes('openlibrary.org')
        ? jsonResponse({ docs: [openLibraryDoc(1)] })
        : jsonResponse({}, false),
    );

    const results = await searchBooksOnline('libro');

    expect(results.map((item) => item.key)).toEqual(['/works/ol1w']);
  });

  it('throws when both catalogues fail', async () => {
    stubFetch(() => jsonResponse({}, false));

    await expect(searchBooksOnline('libro')).rejects.toThrow(
      /Open Library search failed/,
    );
  });

  it('does not swallow an abort from Open Library', async () => {
    const fetchMock = stubFetch(() => {
      const error = new Error('The operation was aborted');
      error.name = 'AbortError';
      throw error;
    });

    await expect(searchBooksOnline('libro')).rejects.toThrow(
      /operation was aborted/,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
