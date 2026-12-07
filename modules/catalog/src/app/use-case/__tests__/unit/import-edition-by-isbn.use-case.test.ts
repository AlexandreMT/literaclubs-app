import { CatalogErrors } from '../../../../catalog.errors';
import { ImportEditionByIsbn } from '../../import-edition-by-isbn.use-case';
import { bookCandidate } from '../mock/book-candidate.mock';
import { ACCOUNT_ID, createCatalogFixture } from '../mock/catalog-fixture';
import { FakeBookMetadataProvider } from '../mock/fake-book-metadata.provider';

function setup() {
  const fixture = createCatalogFixture();
  const source = new FakeBookMetadataProvider();
  const useCase = new ImportEditionByIsbn(
    source,
    fixture.works,
    fixture.editions,
    fixture.authors,
    fixture.transactions,
  );
  return { ...fixture, source, useCase };
}

describe('ImportEditionByIsbn', () => {
  test('INVALID_ISBN before calling the source', async () => {
    const { useCase, source } = setup();

    const result = await useCase.execute({ isbn: '123', accountId: ACCOUNT_ID });

    expect(result.errors).toEqual([CatalogErrors.INVALID_ISBN]);
    expect(source.isbnCalls).toEqual([]);
  });

  test('a known ISBN answers the stored edition without calling the source', async () => {
    const { useCase, source, works, editions } = setup();
    source.isbnResult = bookCandidate();
    const first = await useCase.execute({ isbn: '978-85-359-0277-8', accountId: ACCOUNT_ID });
    source.isbnCalls.length = 0;

    const second = await useCase.execute({ isbn: '9788535902778', accountId: ACCOUNT_ID });

    expect(second.instance).toEqual({ ...first.instance, created: false });
    expect(source.isbnCalls).toEqual([]);
    expect([works.items.size, editions.items.size]).toEqual([1, 1]);
  });

  test('a book found at the source is imported and created', async () => {
    const { useCase, source, editions } = setup();
    source.isbnResult = bookCandidate();

    const result = await useCase.execute({ isbn: '9788535902778', accountId: ACCOUNT_ID });

    expect(result.instance.created).toBe(true);
    expect(editions.items.get(result.instance.editionId)!.createdBy).toBe(ACCOUNT_ID);
  });

  test('source null becomes ISBN_NOT_FOUND', async () => {
    const { useCase } = setup();

    const result = await useCase.execute({ isbn: '9788535902778', accountId: ACCOUNT_ID });

    expect(result.errors).toEqual([CatalogErrors.ISBN_NOT_FOUND]);
  });

  test('source failure becomes CATALOG_SOURCE_UNAVAILABLE', async () => {
    const { useCase, source } = setup();
    source.failWith = 'SOMETHING_ELSE';

    const result = await useCase.execute({ isbn: '9788535902778', accountId: ACCOUNT_ID });

    expect(result.errors).toEqual([CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]);
  });

  test('an incomplete candidate from the source reaches the caller as EXTERNAL_BOOK_INCOMPLETE', async () => {
    const { useCase, source, editions } = setup();
    source.isbnResult = bookCandidate({ work: { title: '', authors: [] } });

    const result = await useCase.execute({ isbn: '9788535902778', accountId: ACCOUNT_ID });

    expect(result.errors).toEqual([CatalogErrors.EXTERNAL_BOOK_INCOMPLETE]);
    expect(editions.items.size).toBe(0);
  });

  test('ISBN-10 input is looked up as ISBN-13', async () => {
    const { useCase, source } = setup();

    await useCase.execute({ isbn: '8535902775', accountId: ACCOUNT_ID });

    expect(source.isbnCalls).toEqual(['9788535902778']);
  });
});
