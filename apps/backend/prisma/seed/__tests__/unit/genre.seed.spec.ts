import { loadGenreSeedRows, toGenreSeeds } from '../../genre.seed';

describe('genre seed', () => {
  test('every row of genres.json passes Genre.tryCreate', () => {
    const rows = loadGenreSeedRows();
    const genres = toGenreSeeds(rows);

    expect(genres).toHaveLength(rows.length);
    expect(genres.length).toBeGreaterThanOrEqual(20);
    for (const genre of genres) {
      expect(genre.nameIn('pt-BR')).not.toBeNull();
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

  test('a refused row makes it throw, listing every refused row', () => {
    const [valid] = loadGenreSeedRows();

    expect(() =>
      toGenreSeeds([
        { ...valid!, key: 'Not A Key' },
        { ...valid!, name: '' },
      ]),
    ).toThrow(/Invalid genre seed rows[\s\S]*\n[\s\S]*:/);
  });
});
