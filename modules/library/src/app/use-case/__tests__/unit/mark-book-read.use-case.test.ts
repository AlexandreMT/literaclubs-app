import {
  DisplayedShelf,
  LIBRARY_READING_FINISHED_EVENT,
  LibraryErrors,
  LibraryItem,
  MarkBookRead,
  ReadingStatus,
  Shelf,
} from '../../../../index';
import { aBook, aReading } from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const MISSING_BOOK_ID = '88888888-8888-4888-8888-888888888888';
const NOW = new Date('2026-12-07T12:00:00.000Z');

describe('MarkBookRead', () => {
  let repo: InMemoryLibraryItemRepository;
  let events: FakeEventPublisher;
  let useCase: MarkBookRead;

  beforeEach(() => {
    repo = new InMemoryLibraryItemRepository();
    events = new FakeEventPublisher();
    useCase = new MarkBookRead(repo, events, () => NOW);
  });

  test('marks a shelved book read with a date, clears shelf, returns remove_reading undo, and publishes event', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.TO_READ, readings: [] }));
    await repo.create(book);

    const out = await useCase.execute({ accountId: OWNER_ID, bookId: book.id, finishedOn: '2026-12-01' });

    expect(out.isOk).toBe(true);
    const updated = repo.only();
    expect(updated.shelf).toBeUndefined();
    expect(updated.displayedShelf).toBe(DisplayedShelf.FINISHED);
    expect(updated.readings).toHaveLength(1);
    const reading = updated.readings[0]!;
    expect(reading.status).toBe(ReadingStatus.FINISHED);
    expect(reading.finishedOn).toBe('2026-12-01');
    expect(out.instance).toEqual({
      bookId: book.id,
      displayedShelf: DisplayedShelf.FINISHED,
      undo: { kind: 'remove_reading', readingId: reading.id, shelf: Shelf.TO_READ },
    });
    expect(events.published).toEqual([
      {
        name: LIBRARY_READING_FINISHED_EVENT,
        occurredAt: NOW,
        payload: {
          accountId: OWNER_ID,
          workId: book.workId,
          readingId: reading.id,
          finishedOn: '2026-12-01',
        },
      },
    ]);
  });

  test('marks a book read without a date as an undated finished reading and publishes event without finishedOn', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.WISHLIST, readings: [] }));
    await repo.create(book);

    const out = await useCase.execute({ accountId: OWNER_ID, bookId: book.id });

    expect(out.isOk).toBe(true);
    const reading = repo.only().readings[0]!;
    expect(reading.isUndated).toBe(true);
    expect(out.instance.undo).toEqual({ kind: 'remove_reading', readingId: reading.id, shelf: Shelf.WISHLIST });
    expect(events.published).toEqual([
      {
        name: LIBRARY_READING_FINISHED_EVENT,
        occurredAt: NOW,
        payload: {
          accountId: OWNER_ID,
          workId: book.workId,
          readingId: reading.id,
        },
      },
    ]);
  });

  test('refuses when an open reading exists and publishes no events', async () => {
    const book = LibraryItem.create(
      aBook({ accountId: OWNER_ID, readings: [aReading({ status: ReadingStatus.READING, startedOn: '2026-12-01' })] }),
    );
    await repo.create(book);

    const out = await useCase.execute({ accountId: OWNER_ID, bookId: book.id, finishedOn: '2026-12-07' });

    expect(out.errors).toEqual([LibraryErrors.OPEN_READING_EXISTS]);
    expect(events.published).toEqual([]);
  });

  test('validates finishedOn dates, ownership, and ids', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.TO_READ, readings: [] }));
    await repo.create(book);

    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id, finishedOn: '2026-12-09' })).errors).toEqual([
      LibraryErrors.READING_DATE_IN_FUTURE,
    ]);
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id, finishedOn: '2026' })).errors).toEqual([
      LibraryErrors.READING_DATE_PRECISION_INVALID,
    ]);
    expect((await useCase.execute({ accountId: OTHER_ACCOUNT_ID, bookId: book.id })).errors).toEqual([
      LibraryErrors.BOOK_NOT_FOUND,
    ]);
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: MISSING_BOOK_ID })).errors).toEqual([
      LibraryErrors.BOOK_NOT_FOUND,
    ]);
    expect((await useCase.execute({ accountId: 'bad', bookId: book.id })).errors).toEqual(['INVALID_ID']);
  });

  test('save failure stops before publishing; event publisher failure does not fail command', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.TO_READ, readings: [] }));
    await repo.create(book);

    repo.failOnSave = 'SAVE_ERROR';
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id })).errors).toEqual(['SAVE_ERROR']);
    expect(events.published).toEqual([]);

    repo.failOnSave = undefined;
    events.shouldThrow = true;
    const ok = await useCase.execute({ accountId: OWNER_ID, bookId: book.id });
    expect(ok.isOk).toBe(true);
    expect(repo.only().displayedShelf).toBe(DisplayedShelf.FINISHED);
  });
});
