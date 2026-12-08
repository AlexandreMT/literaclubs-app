import type { EditionSummaryDTO } from '@literaclubs/catalog';
import { DisplayedShelf, LibraryErrors, LibraryItem, ReadingStatus, Shelf, StartReading } from '../../../../index';
import { aBook, aReading } from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { FakeWorkEditionsQuery } from '../mock/fake-work-editions.query';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const WORK_ID = '22222222-2222-4222-8222-222222222222';
const EDITION_DEFAULT = '33333333-3333-4333-8333-333333333331';
const EDITION_PREFERRED = '33333333-3333-4333-8333-333333333332';
const EDITION_EXPLICIT = '33333333-3333-4333-8333-333333333333';
const OTHER_WORK_EDITION = '33333333-3333-4333-8333-333333333339';
const MISSING_BOOK_ID = '88888888-8888-4888-8888-888888888888';
const NOW = new Date('2026-12-07T12:00:00.000Z');

function makeEdition(overrides: Partial<EditionSummaryDTO> = {}): EditionSummaryDTO {
  return {
    editionId: EDITION_DEFAULT,
    workId: WORK_ID,
    title: 'Dom Casmurro',
    pageCount: 320,
    format: 'physical' as EditionSummaryDTO['format'],
    isDefault: true,
    unreviewed: false,
    ...overrides,
  };
}

describe('StartReading', () => {
  let repo: InMemoryLibraryItemRepository;
  let editions: FakeWorkEditionsQuery;
  let useCase: StartReading;

  beforeEach(() => {
    repo = new InMemoryLibraryItemRepository();
    editions = new FakeWorkEditionsQuery();
    editions.setWork(WORK_ID, [
      makeEdition({ editionId: EDITION_DEFAULT, pageCount: 320, isDefault: true }),
      makeEdition({ editionId: EDITION_PREFERRED, pageCount: 256, isDefault: false }),
      makeEdition({ editionId: EDITION_EXPLICIT, pageCount: 400, isDefault: false }),
    ]);
    useCase = new StartReading(repo, editions, () => NOW);
  });

  test('starts from a shelf using preferredEditionId and copies its pageCount to totalPages', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: WORK_ID,
        shelf: Shelf.TO_READ,
        preferredEditionId: EDITION_PREFERRED,
        readings: [],
      }),
    );
    await repo.create(book);

    const out = await useCase.execute({
      accountId: OWNER_ID,
      bookId: book.id,
      startedOn: '2026-12-07',
    });

    expect(out.isOk).toBe(true);
    const updated = repo.only();
    expect(updated.shelf).toBeUndefined();
    expect(updated.displayedShelf).toBe(DisplayedShelf.READING);
    expect(updated.openReading).toBeDefined();
    expect(updated.openReading?.editionId).toBe(EDITION_PREFERRED);
    expect(updated.openReading?.totalPages).toBe(256);
    expect(updated.openReading?.startedOn).toBe('2026-12-07');
    expect(out.instance).toEqual({
      bookId: book.id,
      displayedShelf: DisplayedShelf.READING,
      undo: { kind: 'remove_reading', readingId: updated.openReading!.id, shelf: Shelf.TO_READ },
    });
  });

  test('falls back to the work default edition when preferredEditionId is absent or missing from editions', async () => {
    const withoutPreferred = LibraryItem.create(
      aBook({ accountId: OWNER_ID, workId: WORK_ID, shelf: Shelf.WISHLIST, readings: [] }),
    );
    const secondWorkId = '22222222-2222-4222-8222-222222222229';
    editions.setWork(secondWorkId, [
      makeEdition({ editionId: EDITION_DEFAULT, workId: secondWorkId, pageCount: 320, isDefault: true }),
    ]);
    const stalePreferred = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: secondWorkId,
        shelf: Shelf.TO_READ,
        preferredEditionId: OTHER_WORK_EDITION,
        readings: [],
      }),
    );
    expect((await repo.create(withoutPreferred)).isOk).toBe(true);
    expect((await repo.create(stalePreferred)).isOk).toBe(true);

    const outA = await useCase.execute({ accountId: OWNER_ID, bookId: withoutPreferred.id, startedOn: '2026-12' });
    const outB = await useCase.execute({ accountId: OWNER_ID, bookId: stalePreferred.id, startedOn: '2026-12' });

    expect(outA.isOk).toBe(true);
    expect(outB.isOk).toBe(true);
    const storedA = (await repo.findById(withoutPreferred.id)).instance!;
    const storedB = (await repo.findById(stalePreferred.id)).instance!;
    expect(storedA.openReading?.editionId).toBe(EDITION_DEFAULT);
    expect(storedA.openReading?.totalPages).toBe(320);
    expect(storedB.openReading?.editionId).toBe(EDITION_DEFAULT);
    expect(storedB.openReading?.totalPages).toBe(320);
  });

  test('uses explicit editionId and its pageCount without changing preferredEditionId', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: WORK_ID,
        shelf: Shelf.TO_READ,
        preferredEditionId: EDITION_PREFERRED,
        readings: [],
      }),
    );
    await repo.create(book);

    const out = await useCase.execute({
      accountId: OWNER_ID,
      bookId: book.id,
      startedOn: '2026-12-07',
      editionId: EDITION_EXPLICIT,
    });

    expect(out.isOk).toBe(true);
    const updated = repo.only();
    expect(updated.preferredEditionId).toBe(EDITION_PREFERRED);
    expect(updated.openReading?.editionId).toBe(EDITION_EXPLICIT);
    expect(updated.openReading?.totalPages).toBe(400);
  });

  test('allows starting a reread from finished or abandoned with null shelf in undo', async () => {
    const finished = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: WORK_ID,
        shelf: undefined,
        readings: [aReading({ status: ReadingStatus.FINISHED, startedOn: '2026-10-01', finishedOn: '2026-10-20' })],
      }),
    );
    await repo.create(finished);

    const out = await useCase.execute({ accountId: OWNER_ID, bookId: finished.id, startedOn: '2026-12-01' });

    expect(out.isOk).toBe(true);
    const updated = repo.only();
    expect(updated.readings).toHaveLength(2);
    expect(out.instance.undo).toEqual({
      kind: 'remove_reading',
      readingId: updated.openReading!.id,
      shelf: null,
    });
  });

  test('rejects explicit editionId from another work with EDITION_NOT_OF_WORK', async () => {
    const book = LibraryItem.create(
      aBook({ accountId: OWNER_ID, workId: WORK_ID, shelf: Shelf.TO_READ, readings: [] }),
    );
    await repo.create(book);

    const out = await useCase.execute({
      accountId: OWNER_ID,
      bookId: book.id,
      startedOn: '2026-12-07',
      editionId: OTHER_WORK_EDITION,
    });

    expect(out.errors).toEqual([LibraryErrors.EDITION_NOT_OF_WORK]);
    expect(repo.only().readings).toEqual([]);
  });

  test('rejects when an open reading already exists before querying catalog editions', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: WORK_ID,
        readings: [aReading({ status: ReadingStatus.PAUSED, startedOn: '2026-11-01' })],
      }),
    );
    await repo.create(book);

    const out = await useCase.execute({
      accountId: OWNER_ID,
      bookId: book.id,
      startedOn: '2026-12-07',
    });

    expect(out.errors).toEqual([LibraryErrors.OPEN_READING_EXISTS]);
    expect(editions.calls).toEqual([]);
  });

  test('validates startedOn requirement, date rules, and overlaps', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: WORK_ID,
        shelf: undefined,
        readings: [aReading({ status: ReadingStatus.FINISHED, startedOn: '2026-11-01', finishedOn: '2026-11-20' })],
      }),
    );
    await repo.create(book);

    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id, startedOn: '' })).errors).toEqual([
      LibraryErrors.READING_START_REQUIRED,
    ]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, bookId: book.id, startedOn: undefined as unknown as string }))
        .errors,
    ).toEqual([LibraryErrors.READING_START_REQUIRED]);
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id, startedOn: '2026-12-09' })).errors).toEqual([
      LibraryErrors.READING_DATE_IN_FUTURE,
    ]);
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id, startedOn: '2026' })).errors).toEqual([
      LibraryErrors.READING_DATE_PRECISION_INVALID,
    ]);
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id, startedOn: '2026-11-10' })).errors).toEqual([
      LibraryErrors.READING_OVERLAP,
    ]);
  });

  test('missing or another account book fails BOOK_NOT_FOUND; invalid ids fail INVALID_ID', async () => {
    const book = LibraryItem.create(
      aBook({ accountId: OWNER_ID, workId: WORK_ID, shelf: Shelf.TO_READ, readings: [] }),
    );
    await repo.create(book);

    expect(
      (await useCase.execute({ accountId: OTHER_ACCOUNT_ID, bookId: book.id, startedOn: '2026-12-07' })).errors,
    ).toEqual([LibraryErrors.BOOK_NOT_FOUND]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, bookId: MISSING_BOOK_ID, startedOn: '2026-12-07' })).errors,
    ).toEqual([LibraryErrors.BOOK_NOT_FOUND]);
    expect((await useCase.execute({ accountId: 'bad', bookId: book.id, startedOn: '2026-12-07' })).errors).toEqual([
      'INVALID_ID',
    ]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, bookId: book.id, startedOn: '2026-12-07', editionId: 'bad' }))
        .errors,
    ).toEqual(['INVALID_ID']);
  });

  test('propagates catalog edition query and repository save failures', async () => {
    const book = LibraryItem.create(
      aBook({ accountId: OWNER_ID, workId: WORK_ID, shelf: Shelf.TO_READ, readings: [] }),
    );
    await repo.create(book);

    editions.failWith = 'EDITIONS_UNAVAILABLE';
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id, startedOn: '2026-12-07' })).errors).toEqual([
      'EDITIONS_UNAVAILABLE',
    ]);

    editions.failWith = undefined;
    editions.editionsByWork.delete(WORK_ID);
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id, startedOn: '2026-12-07' })).errors).toEqual([
      LibraryErrors.WORK_NOT_FOUND,
    ]);

    editions.setWork(WORK_ID, [makeEdition({ pageCount: undefined })]);
    repo.failOnSave = LibraryErrors.OPEN_READING_EXISTS;
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id, startedOn: '2026-12-07' })).errors).toEqual([
      LibraryErrors.OPEN_READING_EXISTS,
    ]);
  });

  test('falls back to first edition when no edition is marked default', async () => {
    editions.setWork(WORK_ID, [
      makeEdition({ editionId: EDITION_PREFERRED, pageCount: 256, isDefault: false }),
      makeEdition({ editionId: EDITION_EXPLICIT, pageCount: 400, isDefault: false }),
    ]);
    const book = LibraryItem.create(
      aBook({ accountId: OWNER_ID, workId: WORK_ID, shelf: Shelf.TO_READ, readings: [] }),
    );
    await repo.create(book);

    const out = await useCase.execute({ accountId: OWNER_ID, bookId: book.id, startedOn: '2026-12-07' });

    expect(out.isOk).toBe(true);
    expect(repo.only().openReading?.editionId).toBe(EDITION_PREFERRED);
    expect(repo.only().openReading?.totalPages).toBe(256);
  });
});
