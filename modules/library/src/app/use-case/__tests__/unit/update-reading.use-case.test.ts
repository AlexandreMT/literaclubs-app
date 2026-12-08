import type { EditionSummaryDTO } from '@literaclubs/catalog';
import {
  DisplayedShelf,
  LibraryErrors,
  LibraryItem,
  ReadingProgressSource,
  ReadingStatus,
  UpdateReading,
} from '../../../../index';
import { aBook, aReading } from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { FakeWorkEditionsQuery } from '../mock/fake-work-editions.query';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const WORK_ID = '22222222-2222-4222-8222-222222222222';
const EDITION_A = '33333333-3333-4333-8333-333333333331';
const EDITION_SHORTER = '33333333-3333-4333-8333-333333333332';
const EDITION_LONGER = '33333333-3333-4333-8333-333333333333';
const EDITION_NO_PAGES = '33333333-3333-4333-8333-333333333334';
const OTHER_WORK_EDITION = '33333333-3333-4333-8333-333333333339';
const READING_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const READING_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MISSING_READING_ID = '88888888-8888-4888-8888-888888888888';
const NOW = new Date('2026-12-07T12:00:00.000Z');

function makeEdition(overrides: Partial<EditionSummaryDTO> = {}): EditionSummaryDTO {
  return {
    editionId: EDITION_A,
    workId: WORK_ID,
    title: 'Dom Casmurro',
    pageCount: 320,
    format: 'physical' as EditionSummaryDTO['format'],
    isDefault: true,
    unreviewed: false,
    ...overrides,
  };
}

describe('UpdateReading', () => {
  let repo: InMemoryLibraryItemRepository;
  let editions: FakeWorkEditionsQuery;
  let useCase: UpdateReading;

  beforeEach(() => {
    repo = new InMemoryLibraryItemRepository();
    editions = new FakeWorkEditionsQuery();
    editions.setWork(WORK_ID, [
      makeEdition({ editionId: EDITION_A, pageCount: 320, isDefault: true }),
      makeEdition({ editionId: EDITION_SHORTER, pageCount: 180, isDefault: false }),
      makeEdition({ editionId: EDITION_LONGER, pageCount: 410, isDefault: false }),
      makeEdition({ editionId: EDITION_NO_PAGES, pageCount: undefined, isDefault: false }),
    ]);
    useCase = new UpdateReading(repo, editions, () => NOW);
  });

  test('choosing another edition copies its pages and becomes the preferred edition', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: WORK_ID,
        preferredEditionId: EDITION_A,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            editionId: EDITION_A,
            totalPages: 320,
            startedOn: '2026-11-01',
            progress: { kind: 'page', value: 120 },
          }),
        ],
      }),
    );
    await repo.create(book);

    const out = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      editionId: EDITION_LONGER,
    });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      bookId: book.id,
      displayedShelf: DisplayedShelf.READING,
      undo: null,
    });
    const updated = repo.only();
    expect(updated.preferredEditionId).toBe(EDITION_LONGER);
    expect(updated.readingById(READING_1)!.editionId).toBe(EDITION_LONGER);
    expect(updated.readingById(READING_1)!.totalPages).toBe(410);
    expect(updated.readingById(READING_1)!.progress).toEqual({ kind: 'page', value: 120 });
  });

  test('choosing an edition with fewer pages than the current page fails PROGRESS_PAGE_OVER_TOTAL and saves nothing', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: WORK_ID,
        preferredEditionId: EDITION_A,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            editionId: EDITION_A,
            totalPages: 320,
            startedOn: '2026-11-01',
            progress: { kind: 'page', value: 250 },
          }),
        ],
      }),
    );
    await repo.create(book);

    const out = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      editionId: EDITION_SHORTER,
    });

    expect(out.errors).toEqual([LibraryErrors.PROGRESS_PAGE_OVER_TOTAL]);
    const stored = repo.only();
    expect(stored.preferredEditionId).toBe(EDITION_A);
    expect(stored.readingById(READING_1)!.editionId).toBe(EDITION_A);
    expect(stored.readingById(READING_1)!.totalPages).toBe(320);
  });

  test('choosing an edition without pageCount clears totalPages when omitted, and respects explicit totalPages when provided', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: WORK_ID,
        preferredEditionId: EDITION_A,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            editionId: EDITION_A,
            totalPages: 320,
            startedOn: '2026-11-01',
            progress: { kind: 'page', value: 100 },
          }),
        ],
      }),
    );
    await repo.create(book);

    const needsTotal = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      editionId: EDITION_NO_PAGES,
    });
    expect(needsTotal.errors).toEqual([LibraryErrors.PROGRESS_PAGE_NEEDS_TOTAL]);
    expect(repo.only().readingById(READING_1)!.totalPages).toBe(320);

    const withExplicitTotal = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      editionId: EDITION_NO_PAGES,
      totalPages: 280,
    });
    expect(withExplicitTotal.isOk).toBe(true);
    expect(repo.only().preferredEditionId).toBe(EDITION_NO_PAGES);
    expect(repo.only().readingById(READING_1)!.editionId).toBe(EDITION_NO_PAGES);
    expect(repo.only().readingById(READING_1)!.totalPages).toBe(280);

    const clearedWithPercent = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      editionId: EDITION_NO_PAGES,
      progress: { kind: 'percent', value: 50 },
    });
    expect(clearedWithPercent.isOk).toBe(true);
    expect(repo.only().readingById(READING_1)!.totalPages).toBeUndefined();
    expect(repo.only().readingById(READING_1)!.progress).toEqual({ kind: 'percent', value: 50 });
  });

  test('patches dates, totalPages, and progress without querying catalog when editionId is omitted or null', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: WORK_ID,
        preferredEditionId: EDITION_A,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.FINISHED,
            editionId: EDITION_A,
            totalPages: 320,
            startedOn: '2026-02-01',
            finishedOn: '2026-02-15',
            progress: { kind: 'page', value: 320 },
          }),
        ],
      }),
    );
    await repo.create(book);

    const edited = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      startedOn: '2026-02-02',
      finishedOn: '2026-02-20',
      totalPages: 350,
      progress: { kind: 'percent', value: 100 },
    });
    expect(edited.isOk).toBe(true);
    expect(editions.calls).toEqual([]);
    const afterEdit = repo.only().readingById(READING_1)!;
    expect(afterEdit.startedOn).toBe('2026-02-02');
    expect(afterEdit.finishedOn).toBe('2026-02-20');
    expect(afterEdit.totalPages).toBe(350);
    expect(afterEdit.progress).toEqual({ kind: 'percent', value: 100 });

    const clearedEdition = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      editionId: null,
      startedOn: null,
      finishedOn: null,
      progress: null,
    });
    expect(clearedEdition.isOk).toBe(true);
    expect(editions.calls).toEqual([]);
    expect(repo.only().preferredEditionId).toBe(EDITION_A);
    expect(repo.only().readingById(READING_1)!.editionId).toBeUndefined();
    expect(repo.only().readingById(READING_1)!.totalPages).toBe(350);
    expect(repo.only().readingById(READING_1)!.startedOn).toBeUndefined();
    expect(repo.only().readingById(READING_1)!.finishedOn).toBeUndefined();
    expect(repo.only().readingById(READING_1)!.progress).toBeUndefined();
  });

  test('rejects edition from another work, future dates, out-of-order dates, overlaps, and invalid fields', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: WORK_ID,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.FINISHED,
            startedOn: '2026-01-01',
            finishedOn: '2026-01-20',
          }),
          aReading({
            id: READING_2,
            status: ReadingStatus.FINISHED,
            startedOn: '2026-02-01',
            finishedOn: '2026-02-15',
            totalPages: 200,
          }),
        ],
      }),
    );
    await repo.create(book);

    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: READING_2, editionId: OTHER_WORK_EDITION })).errors,
    ).toEqual([LibraryErrors.EDITION_NOT_OF_WORK]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: READING_2, finishedOn: '2026-12-09' })).errors,
    ).toEqual([LibraryErrors.READING_DATE_IN_FUTURE]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: READING_2, startedOn: '2026-02-20' })).errors,
    ).toEqual([LibraryErrors.READING_DATES_OUT_OF_ORDER]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: READING_2, startedOn: '2026-01-10' })).errors,
    ).toEqual([LibraryErrors.READING_OVERLAP]);
    expect((await useCase.execute({ accountId: OWNER_ID, readingId: READING_2, totalPages: 0 })).errors).toEqual([
      LibraryErrors.TOTAL_PAGES_INVALID,
    ]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: READING_2, progress: { kind: 'percent', value: 120 } }))
        .errors,
    ).toEqual([LibraryErrors.PROGRESS_INVALID]);
    expect((await useCase.execute({ accountId: OWNER_ID, readingId: READING_2, editionId: '' })).errors).toEqual([
      'INVALID_ID',
    ]);
  });

  test('enforces ownership before querying editions and propagates catalog/repo failures', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: WORK_ID,
        readings: [aReading({ id: READING_1, status: ReadingStatus.READING, startedOn: '2026-11-01' })],
      }),
    );
    await repo.create(book);

    expect(
      (await useCase.execute({ accountId: OTHER_ACCOUNT_ID, readingId: READING_1, editionId: EDITION_LONGER })).errors,
    ).toEqual([LibraryErrors.READING_NOT_FOUND]);
    expect(editions.calls).toEqual([]);

    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: MISSING_READING_ID, totalPages: 100 })).errors,
    ).toEqual([LibraryErrors.READING_NOT_FOUND]);

    editions.failWith = 'CATALOG_ERROR';
    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: READING_1, editionId: EDITION_LONGER })).errors,
    ).toEqual(['CATALOG_ERROR']);

    editions.failWith = undefined;
    editions.editionsByWork.delete(WORK_ID);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: READING_1, editionId: EDITION_LONGER })).errors,
    ).toEqual([LibraryErrors.WORK_NOT_FOUND]);

    editions.setWork(WORK_ID, [makeEdition({ editionId: EDITION_LONGER, pageCount: 410 })]);
    repo.failOnSave = 'DB_ERROR';
    expect((await useCase.execute({ accountId: OWNER_ID, readingId: READING_1, totalPages: 250 })).errors).toEqual([
      'DB_ERROR',
    ]);
  });

  test('editing progress on an open reading records an edit entry with America/Sao_Paulo fallback', async () => {
    const lateUtc = new Date('2026-12-08T01:30:00.000Z');
    const timedUseCase = new UpdateReading(repo, editions, () => lateUtc);
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: WORK_ID,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 320,
            progress: { kind: 'page', value: 40 },
          }),
        ],
      }),
    );
    await repo.create(book);

    const out = await timedUseCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      progress: { kind: 'page', value: 95 },
    });

    expect(out.isOk).toBe(true);
    expect(repo.only().pendingProgressEntries).toHaveLength(1);
    expect(repo.only().pendingProgressEntries[0]).toMatchObject({
      readingId: READING_1,
      progress: { kind: 'page', value: 95 },
      totalPages: 320,
      source: ReadingProgressSource.EDIT,
      recordedAt: lateUtc,
      localDate: '2026-12-07',
    });
  });
});
