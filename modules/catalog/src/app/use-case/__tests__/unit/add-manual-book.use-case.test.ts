import { CatalogErrors } from '../../../../catalog.errors';
import { Edition, EditionFormat } from '../../../../edition';
import { ReviewStatus } from '../../../../record';
import { AddManualBook } from '../../add-manual-book.use-case';
import { ACCOUNT_ID, createCatalogFixture } from '../mock/catalog-fixture';

function setup() {
  const fixture = createCatalogFixture();
  const useCase = new AddManualBook(fixture.works, fixture.editions, fixture.authors, fixture.transactions);
  return { ...fixture, useCase };
}

const input = (overrides: Record<string, unknown> = {}) => ({
  title: 'Livro Novo',
  authors: ['Maria da Silva'],
  accountId: ACCOUNT_ID,
  ...overrides,
});

describe('AddManualBook', () => {
  test('creates a manual work and edition, unreviewed, with createdBy', async () => {
    const { useCase, works, editions, authors } = setup();

    const result = await useCase.execute(input({ pageCount: 120, isbn: '978-85-359-0277-8' }));

    expect(result.isOk).toBe(true);
    const { workId, editionId, created } = result.instance;
    expect(created).toBe(true);
    const work = works.items.get(workId)!;
    const edition = editions.items.get(editionId)!;
    expect(work.source).toEqual({ provider: 'manual' });
    expect(edition.source).toEqual({ provider: 'manual' });
    expect(work.reviewStatus).toBe(ReviewStatus.UNREVIEWED);
    expect(edition.reviewStatus).toBe(ReviewStatus.UNREVIEWED);
    expect(work.createdBy).toBe(ACCOUNT_ID);
    expect(edition.createdBy).toBe(ACCOUNT_ID);
    expect(work.defaultEditionId).toBe(editionId);
    expect(edition.title).toBe('Livro Novo');
    expect(edition.format).toBe(EditionFormat.PHYSICAL);
    expect(edition.pageCount).toBe(120);
    expect(edition.isbn13).toBe('9788535902778');
    expect(authors.items.size).toBe(1);
  });

  test('an ISBN already in the catalog answers that edition', async () => {
    const { useCase, works, editions } = setup();
    const existing = Edition.create({
      workId: '55555555-5555-4555-8555-555555555555',
      title: 'Dom Casmurro',
      isbn13: '9788535902778',
      reviewStatus: 'unreviewed',
      source: { provider: 'manual' },
    });
    editions.items.set(existing.id, existing);

    const result = await useCase.execute(input({ isbn: '8535902775' }));

    expect(result.instance).toEqual({ workId: existing.workId, editionId: existing.id, created: false });
    expect(works.items.size).toBe(0);
  });

  test('an author already in the catalog is reused by normalized name', async () => {
    const { useCase, authors } = setup();
    await useCase.execute(input({ authors: ['Assis, Machado de'] }));

    await useCase.execute(input({ title: 'Outro', authors: ['Machado de Assis'] }));

    expect(authors.items.size).toBe(1);
  });

  test('an ISBN taken by a concurrent insert answers that edition', async () => {
    const { useCase, works, editions } = setup();
    const winner = Edition.create({
      workId: '55555555-5555-4555-8555-555555555555',
      title: 'Dom Casmurro',
      isbn13: '9788535902778',
      reviewStatus: 'unreviewed',
      source: { provider: 'manual' },
    });
    editions.simulateConcurrentInsert(winner);

    const result = await useCase.execute(input({ isbn: '9788535902778' }));

    expect(result.instance).toEqual({ workId: winner.workId, editionId: winner.id, created: false });
    expect(works.items.size).toBe(0);
  });

  test.each([
    [{ title: '' }, CatalogErrors.WORK_TITLE_TOO_SHORT],
    [{ authors: [] }, CatalogErrors.WORK_AUTHOR_REQUIRED],
    [{ isbn: 'x' }, CatalogErrors.INVALID_ISBN],
    [{ pageCount: 0 }, CatalogErrors.EDITION_PAGE_COUNT_INVALID],
  ])('validation codes come from the entities: %j', async (override, code) => {
    const { useCase, works, editions, authors } = setup();

    const result = await useCase.execute(input(override));

    expect(result.errors).toEqual([code]);
    expect([works.items.size, editions.items.size, authors.items.size]).toEqual([0, 0, 0]);
  });
});
