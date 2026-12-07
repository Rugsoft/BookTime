import { describe, expect, it } from 'vitest';
import {
  inferGenreFromSubjects,
  mapGoogleVolume,
  mergeSearchResults,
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
