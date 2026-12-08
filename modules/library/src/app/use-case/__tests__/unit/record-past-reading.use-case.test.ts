import {
  DisplayedShelf,
  LIBRARY_READING_FINISHED_EVENT,
  LibraryErrors,
  LibraryItem,
  ReadingStatus,
  RecordPastReading,
  Shelf,
} from '../../../../index';
import { aBook, aReading } from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const MISSING_BOOK_ID = '88888888-8888-4888-8888-888888888888';
const NOW = new Date('2026-12-07T12:00:00.000Z');

describe('RecordPastReading', () => {
  let repo: InMemoryLibraryItemRepository;
  let events: FakeEventPublisher;
  let useCase: RecordPastReading;

  beforeEach(() => {
    repo = new InMemoryLibraryItemRepository();
    events = new FakeEventPublisher();
    useCase = new RecordPastReading(repo, events, () => NOW);
  });

  test('a past reading with month precision keeps the shelf and publishes library.reading_finished', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.TO_READ, readings: [] }));
    await repo.create(book);

    const out = await useCase.execute({
      accountId: OWNER_ID,
      bookId: book.id,
      finishedOn: '2019-05',
    });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      bookId: book.id,
      displayedShelf: DisplayedShelf.TO_READ,
      undo: null,
    });

    const updated = repo.only();
    expect(updated.shelf).toBe(Shelf.TO_READ);
    expect(updated.readings).toHaveLength(1);
    const reading = updated.readings[0]!;
    expect(reading.status).toBe(ReadingStatus.FINISHED);
    expect(reading.finishedOn).toBe('2019-05');
    expect(events.published).toEqual([
      {
        name: LIBRARY_READING_FINISHED_EVENT,
        occurredAt: NOW,
        payload: {
          accountId: OWNER_ID,
          workId: book.workId,
          readingId: reading.id,
          finishedOn: '2019-05',
        },
      },
    ]);
  });

  test('supports undated or ranged past readings and keeps an active reading as displayedShelf', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [aReading({ status: ReadingStatus.READING, startedOn: '2026-12-01' })],
      }),
    );
    await repo.create(book);

    const undated = await useCase.execute({ accountId: OWNER_ID, bookId: book.id });
    expect(undated.isOk).toBe(true);
    expect(undated.instance.displayedShelf).toBe(DisplayedShelf.READING);

    const ranged = await useCase.execute({
      accountId: OWNER_ID,
      bookId: book.id,
      startedOn: '2018-03-01',
      finishedOn: '2018-03-20',
    });
    expect(ranged.isOk).toBe(true);
    expect(repo.only().readings).toHaveLength(3);
    expect(events.published).toHaveLength(2);
    expect(events.published[0]!.payload).not.toHaveProperty('finishedOn');
    expect(events.published[1]!.payload).toMatchObject({ finishedOn: '2018-03-20' });
  });

  test('rejects future dates, invalid precision, missing finish with start, out-of-order, and overlaps without publishing', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({
            status: ReadingStatus.FINISHED,
            startedOn: '2026-01-01',
            finishedOn: '2026-01-20',
          }),
        ],
      }),
    );
    await repo.create(book);

    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id, finishedOn: '2026-12-09' })).errors).toEqual([
      LibraryErrors.READING_DATE_IN_FUTURE,
    ]);
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id, finishedOn: '2019' })).errors).toEqual([
      LibraryErrors.READING_DATE_PRECISION_INVALID,
    ]);
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id, startedOn: '2020-05-01' })).errors).toEqual([
      LibraryErrors.READING_FINISH_DATE_REQUIRED,
    ]);
    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          bookId: book.id,
          startedOn: '2020-05-10',
          finishedOn: '2020-05-01',
        })
      ).errors,
    ).toEqual([LibraryErrors.READING_DATES_OUT_OF_ORDER]);
    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          bookId: book.id,
          startedOn: '2026-01-05',
          finishedOn: '2026-01-15',
        })
      ).errors,
    ).toEqual([LibraryErrors.READING_OVERLAP]);
    expect(events.published).toEqual([]);
  });

  test('enforces ownership, validates ids, and keeps event publishing best-effort', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, shelf: Shelf.WISHLIST, readings: [] }));
    await repo.create(book);

    expect((await useCase.execute({ accountId: OTHER_ACCOUNT_ID, bookId: book.id })).errors).toEqual([
      LibraryErrors.BOOK_NOT_FOUND,
    ]);
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: MISSING_BOOK_ID })).errors).toEqual([
      LibraryErrors.BOOK_NOT_FOUND,
    ]);
    expect((await useCase.execute({ accountId: 'bad', bookId: book.id })).errors).toEqual(['INVALID_ID']);

    repo.failOnSave = 'DB_ERROR';
    expect((await useCase.execute({ accountId: OWNER_ID, bookId: book.id })).errors).toEqual(['DB_ERROR']);
    expect(events.published).toEqual([]);

    repo.failOnSave = undefined;
    events.shouldThrow = true;
    const ok = await useCase.execute({ accountId: OWNER_ID, bookId: book.id, finishedOn: '2021-07' });
    expect(ok.isOk).toBe(true);
    expect(repo.only().readings).toHaveLength(1);
    expect(repo.only().displayedShelf).toBe(DisplayedShelf.WISHLIST);
  });
});
