import { CATALOG_SOURCE_TIMEOUT_MS } from '../../../../catalog.constant';
import { CatalogErrors } from '../../../../catalog.errors';
import { SearchCatalog } from '../../search-catalog.use-case';
import { bookCandidate } from '../mock/book-candidate.mock';
import { FakeBookMetadataProvider } from '../mock/fake-book-metadata.provider';
import { FakeCatalogSearchQuery, ownHit } from '../mock/fake-catalog-search.query';

function setup() {
  const own = new FakeCatalogSearchQuery();
  const source = new FakeBookMetadataProvider();
  return { own, source, useCase: new SearchCatalog(own, source) };
}

describe('SearchCatalog', () => {
  test('fewer than 3 characters after trimming → SEARCH_QUERY_TOO_SHORT', async () => {
    const { useCase, own, source } = setup();

    const result = await useCase.execute({ query: '  ab ' });

    expect(result.isFailure).toBe(true);
    expect(result.errors).toContain(CatalogErrors.SEARCH_QUERY_TOO_SHORT);
    expect(own.calls).toHaveLength(0);
    expect(source.searchCalls).toHaveLength(0);
  });

  test('text search sends normalized title and name to the own query', async () => {
    const { useCase, own, source } = setup();

    await useCase.execute({ query: 'O Alienista' });

    expect(own.calls).toEqual([{ titleText: 'alienista', nameText: 'o alienista', limit: 10 }]);
    expect(source.searchCalls).toEqual([{ query: 'O Alienista', limit: 20 }]);
  });

  test('an ISBN with hyphens is an ISBN search on both sides', async () => {
    const { useCase, own, source } = setup();

    await useCase.execute({ query: '978-85-359-0277-8' });

    expect(own.calls).toEqual([{ isbn13: '9788535902778', limit: 10 }]);
    expect(source.isbnCalls).toEqual(['9788535902778']);
    expect(source.searchCalls).toHaveLength(0);
  });

  test('a book found by both doors shows once, as a catalog row', async () => {
    const { useCase, own, source } = setup();
    own.hits = [ownHit({ isbn13s: ['9788535902778'] })];
    source.isbnResult = bookCandidate();

    const result = await useCase.execute({ query: '9788535902778' });

    expect(result.instance).toMatchObject({ externalUnavailable: false, rows: [{ origin: 'catalog' }] });
    expect(result.instance.rows).toHaveLength(1);
  });

  test('source down → own rows and externalUnavailable true', async () => {
    const { useCase, own, source } = setup();
    own.hits = [ownHit()];
    source.failWith = 'CATALOG_SOURCE_UNAVAILABLE';

    const result = await useCase.execute({ query: 'alienista' });

    expect(result.isFailure).toBe(false);
    expect(result.instance.externalUnavailable).toBe(true);
    expect(result.instance.rows.map((row) => row.workId)).toEqual(['work-1']);
  });

  test('own query failure fails the search', async () => {
    const { useCase, own } = setup();
    own.failWith = 'SOMETHING_BROKE';

    const result = await useCase.execute({ query: 'alienista' });

    expect(result.isFailure).toBe(true);
    expect(result.errors).toContain('SOMETHING_BROKE');
  });

  describe('overall deadline of the external branch', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    test('a text source that never answers → own rows and externalUnavailable true after the deadline', async () => {
      const { useCase, own, source } = setup();
      own.hits = [ownHit()];
      source.search = () => new Promise(() => undefined);

      const pending = useCase.execute({ query: 'alienista' });
      await jest.advanceTimersByTimeAsync(CATALOG_SOURCE_TIMEOUT_MS);
      const result = await pending;

      expect(result.instance.externalUnavailable).toBe(true);
      expect(result.instance.rows.map((row) => row.workId)).toEqual(['work-1']);
    });

    test('an ISBN source that never answers → externalUnavailable true after the deadline', async () => {
      const { useCase, own, source } = setup();
      own.hits = [ownHit()];
      source.findByIsbn = () => new Promise(() => undefined);

      const pending = useCase.execute({ query: '9788535902778' });
      await jest.advanceTimersByTimeAsync(CATALOG_SOURCE_TIMEOUT_MS);
      const result = await pending;

      expect(result.instance.externalUnavailable).toBe(true);
      expect(result.instance.rows).toHaveLength(1);
    });

    test('a failing findByIsbn → externalUnavailable true', async () => {
      const { useCase, own, source } = setup();
      own.hits = [ownHit()];
      source.failWith = 'CATALOG_SOURCE_UNAVAILABLE';

      const result = await useCase.execute({ query: '9788535902778' });

      expect(result.instance.externalUnavailable).toBe(true);
      expect(result.instance.rows).toHaveLength(1);
    });

    test('a null findByIsbn → externalUnavailable false with own rows', async () => {
      const { useCase, own } = setup();
      own.hits = [ownHit()];

      const result = await useCase.execute({ query: '9788535902778' });

      expect(result.instance.externalUnavailable).toBe(false);
      expect(result.instance.rows).toHaveLength(1);
    });
  });
});
