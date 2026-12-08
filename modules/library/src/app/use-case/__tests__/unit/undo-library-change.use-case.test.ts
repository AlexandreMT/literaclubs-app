import {
  DisplayedShelf,
  LibraryErrors,
  LibraryItem,
  ReadingProgressSource,
  ReadingStatus,
  Shelf,
  UndoLibraryChange,
} from '../../../../index';
import { aBook, aReading } from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const MISSING_BOOK_ID = '88888888-8888-4888-8888-888888888888';
const READING_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const READING_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const NOW = new Date('2026-12-07T12:00:00.000Z');

describe('UndoLibraryChange', () => {
  let repo: InMemoryLibraryItemRepository;
  let useCase: UndoLibraryChange;

  beforeEach(() => {
    repo = new InMemoryLibraryItemRepository();
    useCase = new UndoLibraryChange(repo, () => NOW);
  });

  test('undoes a shelf move and returns undo: null', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.WISHLIST, readings: [] }));
    await repo.create(book);

    const out = await useCase.execute({
      accountId: OWNER_ID,
      bookId: book.id,
      undo: { kind: 'restore_shelf', shelf: Shelf.TO_READ },
    });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      bookId: book.id,
      displayedShelf: DisplayedShelf.TO_READ,
      undo: null,
    });
    expect(repo.only().shelf).toBe(Shelf.TO_READ);
  });

  test('undoes a start by removing the reading and restoring the shelf, and replay fails READING_NOT_FOUND', async () => {
    const started = LibraryItem.create(
      aBook({ accountId: OWNER_ID, shelf: Shelf.WISHLIST, readings: [] }),
    ).startReading({ readingId: READING_1, startedOn: '2026-12-07' }, NOW).instance;
    await repo.create(started.book);

    const first = await useCase.execute({
      accountId: OWNER_ID,
      bookId: started.book.id,
      undo: started.undo,
    });

    expect(first.isOk).toBe(true);
    expect(first.instance).toEqual({
      bookId: started.book.id,
      displayedShelf: DisplayedShelf.WISHLIST,
      undo: null,
    });
    expect(repo.only().readings).toEqual([]);

    const replay = await useCase.execute({
      accountId: OWNER_ID,
      bookId: started.book.id,
      undo: started.undo,
    });

    expect(replay.errors).toEqual([LibraryErrors.READING_NOT_FOUND]);
  });

  test('undoes a pause and restores reading status with the same page progress', async () => {
    const readingBook = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 250,
            progress: { kind: 'page', value: 84 },
          }),
        ],
      }),
    );
    const paused = readingBook.changeStatus(READING_1, { status: ReadingStatus.PAUSED }, NOW, '2026-12-07').instance;
    await repo.create(paused.book);

    const out = await useCase.execute({
      accountId: OWNER_ID,
      bookId: paused.book.id,
      undo: paused.undo,
    });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      bookId: paused.book.id,
      displayedShelf: DisplayedShelf.READING,
      undo: null,
    });
    const restored = repo.only().readingById(READING_1)!;
    expect(restored.status).toBe(ReadingStatus.READING);
    expect(restored.progress).toEqual({ kind: 'page', value: 84 });
  });

  test('rejects malformed or forged undo shapes with UNDO_INVALID', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.TO_READ, readings: [] }));
    await repo.create(book);

    for (const badUndo of [
      null,
      undefined,
      'restore_shelf',
      { kind: 'made_up' },
      { kind: 'restore_shelf', shelf: 'reading' },
      { kind: 'restore_shelf', shelf: Shelf.TO_READ, extra: 1 },
      { kind: 'remove_reading', readingId: 'bad', shelf: Shelf.TO_READ },
    ]) {
      const out = await useCase.execute({ accountId: OWNER_ID, bookId: book.id, undo: badUndo });
      expect(out.errors).toEqual([LibraryErrors.UNDO_INVALID]);
    }
  });

  test('enforces domain invariants on undo (reopen conflict, shelf conflict, empty book)', async () => {
    const withTwo = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.FINISHED,
            startedOn: '2026-01-01',
            finishedOn: '2026-01-10',
          }),
          aReading({ id: READING_2, status: ReadingStatus.READING, startedOn: '2026-11-01' }),
        ],
      }),
    );
    await repo.create(withTwo);

    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          bookId: withTwo.id,
          undo: {
            kind: 'restore_reading',
            readingId: READING_1,
            status: ReadingStatus.READING,
            progress: null,
            finishedOn: null,
          },
        })
      ).errors,
    ).toEqual([LibraryErrors.READING_REOPEN_NOT_ALLOWED]);

    const onlyOne = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: '22222222-2222-4222-8222-222222222229',
        readings: [aReading({ id: READING_1, status: ReadingStatus.FINISHED })],
      }),
    );
    await repo.create(onlyOne);
    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          bookId: onlyOne.id,
          undo: { kind: 'remove_reading', readingId: READING_1, shelf: null },
        })
      ).errors,
    ).toEqual([LibraryErrors.BOOK_EMPTY]);
  });

  test('missing or another account book fails BOOK_NOT_FOUND; invalid ids and save failures propagate', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.TO_READ, readings: [] }));
    await repo.create(book);
    const validUndo = { kind: 'restore_shelf', shelf: Shelf.WISHLIST };

    expect((await useCase.execute({ accountId: OTHER_ACCOUNT_ID, bookId: book.id, undo: validUndo })).errors).toEqual([
      LibraryErrors.BOOK_NOT_FOUND,
    ]);
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: MISSING_BOOK_ID, undo: validUndo })).errors).toEqual([
      LibraryErrors.BOOK_NOT_FOUND,
    ]);
    expect((await useCase.execute({ accountId: 'bad', bookId: book.id, undo: validUndo })).errors).toEqual([
      'INVALID_ID',
    ]);

    repo.failOnSave = 'DB_ERROR';
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id, undo: validUndo })).errors).toEqual([
      'DB_ERROR',
    ]);
  });

  test('forged undo referencing another book readingId fails READING_NOT_FOUND', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.TO_READ, readings: [] }));
    await repo.create(book);

    const out = await useCase.execute({
      accountId: OWNER_ID,
      bookId: book.id,
      undo: {
        kind: 'restore_reading',
        readingId: READING_2,
        status: ReadingStatus.READING,
        progress: null,
        finishedOn: null,
      },
    });

    expect(out.errors).toEqual([LibraryErrors.READING_NOT_FOUND]);
  });

  test('records an undo progress entry using the provided timeZone or America/Sao_Paulo fallback', async () => {
    const lateUtc = new Date('2026-12-08T01:30:00.000Z');
    const timedUseCase = new UndoLibraryChange(repo, () => lateUtc);
    const open = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 250,
            progress: { kind: 'page', value: 80 },
          }),
        ],
      }),
    );
    const finished = open.changeStatus(
      READING_1,
      { status: ReadingStatus.FINISHED, finishedOn: '2026-12-07' },
      NOW,
      '2026-12-07',
    ).instance;
    // Store a reloaded aggregate without prior pending entries
    await repo.create(
      LibraryItem.create({
        ...finished.book.props,
        pendingProgressEntries: [],
      }),
    );

    const out = await timedUseCase.execute({
      accountId: OWNER_ID,
      bookId: open.id,
      undo: finished.undo,
      timeZone: 'Asia/Tokyo',
    });

    expect(out.isOk).toBe(true);
    expect(repo.only().pendingProgressEntries).toHaveLength(1);
    expect(repo.only().pendingProgressEntries[0]).toMatchObject({
      readingId: READING_1,
      progress: { kind: 'page', value: 80 },
      source: ReadingProgressSource.UNDO,
      recordedAt: lateUtc,
      localDate: '2026-12-08',
    });
  });
});
