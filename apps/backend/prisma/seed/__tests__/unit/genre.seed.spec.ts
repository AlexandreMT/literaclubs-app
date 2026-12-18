import { APP_LOCALES } from '@literaclubs/shared';
import { loadGenreSeedRows, toGenreSeeds } from '../../genre.seed';

describe('genre seed', () => {
  test('every row of genres.json passes Genre.tryCreate across every APP_LOCALES', () => {
    const rows = loadGenreSeedRows();
    const genres = toGenreSeeds(rows);

    expect(genres).toHaveLength(rows.length);
    expect(genres.length).toBeGreaterThanOrEqual(20);
    for (const genre of genres) {
      for (const locale of APP_LOCALES) {
        expect(genre.nameIn(locale)).not.toBeNull();
      }
      expect(genre.active).toBe(true);
    }
  });

  test('ids and keys are unique and every parent is a genre of the file', () => {
    const rows = loadGenreSeedRows();
    const ids = rows.map((row) => row.id);

    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(rows.map((row) => row.key)).size).toBe(rows.length);
    for (const row of rows) {
      if (row.parentGenreId !== null) {
        expect(ids).toContain(row.parentGenreId);
      }
    }
  });

  test('a refused row or missing locale makes it throw, listing every refused row', () => {
    const [valid] = loadGenreSeedRows();
    const { en: _omitted, ...missingEn } = valid!.translations;

    expect(() =>
      toGenreSeeds([
        { ...valid!, key: 'Not A Key' },
        { ...valid!, translations: { ...valid!.translations, en: '' } },
        { ...valid!, key: 'missing-en', translations: missingEn },
      ]),
    ).toThrow(
      /Invalid genre seed rows:\nNot A Key: GENRE_KEY_INVALID\n.*: GENRE_NAME_TOO_SHORT\nmissing-en: missing translations \(en\)/,
    );
  });
});
