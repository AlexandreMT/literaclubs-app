import { loadCatalogSeedRows, toCatalogSeeds } from '../../catalog.seed';

describe('catalog seed', () => {
  test('every row of catalog.json passes the entities, as a manual unreviewed book', () => {
    const seeds = toCatalogSeeds(loadCatalogSeedRows());

    expect(seeds.map(({ work }) => work.title)).toEqual([
      'Dom Casmurro',
      'Úrsula',
      'Os Sertões',
    ]);
    for (const { author, work, edition } of seeds) {
      expect(work.authorIds).toEqual([author.id]);
      expect(work.defaultEditionId).toBe(edition.id);
      expect(edition.workId).toBe(work.id);
      expect(edition.isbn13).toBeUndefined();
      expect(work.reviewStatus).toBe('unreviewed');
      expect(edition.source.provider).toBe('manual');
    }
  });

  test('a refused row makes it throw, listing every refused row', () => {
    const [valid] = loadCatalogSeedRows();

    expect(() =>
      toCatalogSeeds([
        { ...valid!, title: '', workId: 'not-an-id' },
        { ...valid!, authorName: '' },
      ]),
    ).toThrow(/Invalid catalog seed rows[\s\S]*\n[\s\S]*:/);
  });
});
