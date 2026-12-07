import { CatalogErrors } from '../../../../catalog.errors';
import { EXTERNAL_ID_MAX_LENGTH } from '../../../../catalog.constant';
import { ImportCandidate } from '../../import-candidate.use-case';
import { bookCandidate } from '../mock/book-candidate.mock';
import { ACCOUNT_ID, createCatalogFixture } from '../mock/catalog-fixture';
import { FakeBookMetadataProvider } from '../mock/fake-book-metadata.provider';

function setup() {
  const fixture = createCatalogFixture();
  const source = new FakeBookMetadataProvider();
  const useCase = new ImportCandidate(source, fixture.works, fixture.editions, fixture.authors, fixture.transactions);
  return { ...fixture, source, useCase };
}

const input = (overrides: Partial<{ provider: string; externalId: string }> = {}) => ({
  provider: 'open_library',
  externalId: 'OL1M',
  accountId: ACCOUNT_ID,
  ...overrides,
});

describe('ImportCandidate', () => {
  test('an unknown provider fails with EXTERNAL_PROVIDER_INVALID', async () => {
    const { useCase, source } = setup();

    const result = await useCase.execute(input({ provider: 'google_books' }));

    expect(result.errors).toEqual([CatalogErrors.EXTERNAL_PROVIDER_INVALID]);
    expect(source.externalCalls).toEqual([]);
  });

  test('an empty or over-long id fails with EXTERNAL_ID_INVALID', async () => {
    const { useCase, source } = setup();

    const empty = await useCase.execute(input({ externalId: '  ' }));
    const long = await useCase.execute(input({ externalId: 'x'.repeat(EXTERNAL_ID_MAX_LENGTH + 1) }));

    expect(empty.errors).toEqual([CatalogErrors.EXTERNAL_ID_INVALID]);
    expect(long.errors).toEqual([CatalogErrors.EXTERNAL_ID_INVALID]);
    expect(source.externalCalls).toEqual([]);
  });

  test('re-reads the source instead of trusting the client', async () => {
    const { useCase, source, editions } = setup();
    source.externalResult = bookCandidate();

    const result = await useCase.execute(input());

    expect(source.externalCalls).toEqual([{ provider: 'open_library', externalId: 'OL1M' }]);
    expect(result.instance.created).toBe(true);
    expect(editions.items.get(result.instance.editionId)!.title).toBe('Dom Casmurro');
  });

  test('an edition already stored from that source ref answers without calling the source', async () => {
    const { useCase, source } = setup();
    source.externalResult = bookCandidate();
    const first = await useCase.execute(input());
    source.externalCalls.length = 0;

    const second = await useCase.execute(input());

    expect(second.instance).toEqual({ ...first.instance, created: false });
    expect(source.externalCalls).toEqual([]);
  });

  test('source null becomes EXTERNAL_BOOK_NOT_FOUND', async () => {
    const { useCase } = setup();

    const result = await useCase.execute(input());

    expect(result.errors).toEqual([CatalogErrors.EXTERNAL_BOOK_NOT_FOUND]);
  });

  test('source failure becomes CATALOG_SOURCE_UNAVAILABLE', async () => {
    const { useCase, source } = setup();
    source.failWith = 'SOMETHING_ELSE';

    const result = await useCase.execute(input());

    expect(result.errors).toEqual([CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]);
  });

  test('an incomplete candidate from the source reaches the caller as EXTERNAL_BOOK_INCOMPLETE', async () => {
    const { useCase, source } = setup();
    source.externalResult = bookCandidate({ work: { authors: [] } });

    const result = await useCase.execute(input());

    expect(result.errors).toEqual([CatalogErrors.EXTERNAL_BOOK_INCOMPLETE]);
  });
});
