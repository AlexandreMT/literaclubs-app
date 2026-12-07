import { Result } from '@literaclubs/shared';
import { CatalogErrors } from '../../../../catalog.errors';
import { Edition } from '../../../../edition';
import { ExternalProvider, ReviewStatus } from '../../../../record';
import { RegisterCandidate } from '../../register-candidate.use-case';
import { bookCandidate } from '../mock/book-candidate.mock';
import { ACCOUNT_ID, createCatalogFixture } from '../mock/catalog-fixture';

function setup() {
  const fixture = createCatalogFixture();
  const useCase = new RegisterCandidate(fixture.works, fixture.editions, fixture.authors, fixture.transactions);
  return { ...fixture, useCase };
}

describe('RegisterCandidate', () => {
  test('a new candidate creates authors, work and edition, with the edition as default', async () => {
    const { useCase, authors, works, editions } = setup();

    const result = await useCase.execute({ candidate: bookCandidate(), accountId: ACCOUNT_ID });

    expect(result.isOk).toBe(true);
    const { workId, editionId, created } = result.instance;
    expect(created).toBe(true);
    const work = works.items.get(workId)!;
    const edition = editions.items.get(editionId)!;
    expect(work.defaultEditionId).toBe(editionId);
    expect(work.reviewStatus).toBe(ReviewStatus.UNREVIEWED);
    expect(edition.reviewStatus).toBe(ReviewStatus.UNREVIEWED);
    expect(work.createdBy).toBe(ACCOUNT_ID);
    expect(edition.createdBy).toBe(ACCOUNT_ID);
    expect(edition.workId).toBe(workId);
    expect(work.source).toEqual({ provider: 'open_library', externalId: 'OL1W' });
    expect(edition.source).toEqual({ provider: 'open_library', externalId: 'OL1M' });
    expect(work.externalRefs).toEqual([{ provider: ExternalProvider.OPEN_LIBRARY, externalId: 'OL1W' }]);
    expect(authors.items.size).toBe(1);
    expect(work.authorIds).toEqual([...authors.items.keys()]);
  });

  test('the work source falls back to the edition ref when the candidate has no work id', async () => {
    const { useCase, works } = setup();

    const result = await useCase.execute({
      candidate: bookCandidate({ work: { externalWorkId: undefined } }),
      accountId: ACCOUNT_ID,
    });

    const work = works.items.get(result.instance.workId)!;
    expect(work.source).toEqual({ provider: 'open_library', externalId: 'OL1M' });
    expect(work.externalRefs).toEqual([]);
  });

  test('the same source ref twice answers the first edition', async () => {
    const { useCase, editions, works } = setup();
    const first = await useCase.execute({ candidate: bookCandidate(), accountId: ACCOUNT_ID });

    const second = await useCase.execute({ candidate: bookCandidate(), accountId: ACCOUNT_ID });

    expect(second.instance).toEqual({ ...first.instance, created: false });
    expect(editions.items.size).toBe(1);
    expect(works.items.size).toBe(1);
  });

  test('a candidate with a known ISBN-13 reuses that edition', async () => {
    const { useCase, editions, works } = setup();
    const first = await useCase.execute({ candidate: bookCandidate(), accountId: ACCOUNT_ID });

    const second = await useCase.execute({
      candidate: bookCandidate({ source: { externalId: 'OL2M' }, work: { externalWorkId: 'OL9W' } }),
      accountId: ACCOUNT_ID,
    });

    expect(second.instance).toEqual({ ...first.instance, created: false });
    expect(editions.items.size).toBe(1);
    expect(works.items.size).toBe(1);
  });

  test('same Open Library work id adds a new edition to the existing work', async () => {
    const { useCase, editions, works } = setup();
    const first = await useCase.execute({ candidate: bookCandidate(), accountId: ACCOUNT_ID });

    const second = await useCase.execute({
      candidate: bookCandidate({
        source: { externalId: 'OL2M' },
        work: { title: 'Another Title Entirely' },
        edition: { isbn13: '9788535911664' },
      }),
      accountId: ACCOUNT_ID,
    });

    expect(second.instance.created).toBe(true);
    expect(second.instance.workId).toBe(first.instance.workId);
    expect(second.instance.editionId).not.toBe(first.instance.editionId);
    expect(works.items.size).toBe(1);
    expect(editions.items.size).toBe(2);
    expect(works.items.get(first.instance.workId)!.defaultEditionId).toBe(first.instance.editionId);
  });

  test('same normalized title and first author reuses the work, and the new work id is remembered', async () => {
    const { useCase, works } = setup();
    const first = await useCase.execute({ candidate: bookCandidate(), accountId: ACCOUNT_ID });

    const second = await useCase.execute({
      candidate: bookCandidate({
        source: { externalId: 'OL3M' },
        work: { title: 'DOM  casmurro', externalWorkId: 'OL7W' },
        edition: { isbn13: '9788535911664' },
      }),
      accountId: ACCOUNT_ID,
    });

    expect(second.instance.workId).toBe(first.instance.workId);
    expect(second.instance.created).toBe(true);
    expect(works.items.size).toBe(1);
    expect(works.items.get(first.instance.workId)!.externalRefs).toEqual([
      { provider: ExternalProvider.OPEN_LIBRARY, externalId: 'OL1W' },
      { provider: ExternalProvider.OPEN_LIBRARY, externalId: 'OL7W' },
    ]);
  });

  test('an existing author is reused by normalized name', async () => {
    const { useCase, authors } = setup();
    await useCase.execute({
      candidate: bookCandidate({ work: { authors: ['Assis, Machado de'] } }),
      accountId: ACCOUNT_ID,
    });

    await useCase.execute({
      candidate: bookCandidate({
        source: { externalId: 'OL4M' },
        work: { title: 'Memorias Postumas', authors: ['Machado de Assis'], externalWorkId: 'OL8W' },
        edition: { isbn13: '9788535911664' },
      }),
      accountId: ACCOUNT_ID,
    });

    expect(authors.items.size).toBe(1);
  });

  test('EDITION_ALREADY_EXISTS on save answers the existing edition', async () => {
    const { useCase, editions, works, authors } = setup();
    const winner = Edition.create({
      workId: '55555555-5555-4555-8555-555555555555',
      title: 'Dom Casmurro',
      isbn13: '9788535902778',
      reviewStatus: 'unreviewed',
      source: { provider: 'open_library', externalId: 'OL1M' },
    });
    editions.simulateConcurrentInsert(winner);

    const result = await useCase.execute({ candidate: bookCandidate(), accountId: ACCOUNT_ID });

    expect(result.isOk).toBe(true);
    expect(result.instance).toEqual({ workId: winner.workId, editionId: winner.id, created: false });
    expect(editions.items.size).toBe(1);
    expect(works.items.size).toBe(0);
    expect(authors.items.size).toBe(0);
  });

  test('WORK_ALREADY_EXISTS on save (a concurrent import took the work ref) answers the existing edition', async () => {
    const { useCase, editions, works } = setup();
    const winner = Edition.create({
      workId: '55555555-5555-4555-8555-555555555555',
      title: 'Dom Casmurro',
      isbn13: '9788535902778',
      reviewStatus: 'unreviewed',
      source: { provider: 'open_library', externalId: 'OL1M' },
    });
    jest.spyOn(works, 'create').mockImplementation(async () => {
      editions.commitElsewhere(winner);
      return Result.fail(CatalogErrors.WORK_ALREADY_EXISTS);
    });

    const result = await useCase.execute({ candidate: bookCandidate(), accountId: ACCOUNT_ID });

    expect(result.instance).toEqual({ workId: winner.workId, editionId: winner.id, created: false });
  });

  test('an incomplete candidate fails with EXTERNAL_BOOK_INCOMPLETE and writes nothing', async () => {
    const { useCase, editions, works, authors } = setup();

    const noTitle = await useCase.execute({ candidate: bookCandidate({ work: { title: '' } }), accountId: ACCOUNT_ID });
    const noAuthors = await useCase.execute({
      candidate: bookCandidate({ work: { authors: [] } }),
      accountId: ACCOUNT_ID,
    });

    expect(noTitle.errors).toEqual([CatalogErrors.EXTERNAL_BOOK_INCOMPLETE]);
    expect(noAuthors.errors).toEqual([CatalogErrors.EXTERNAL_BOOK_INCOMPLETE]);
    expect([editions.items.size, works.items.size, authors.items.size]).toEqual([0, 0, 0]);
  });
});
