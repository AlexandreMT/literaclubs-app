import {
  ChangeReadingStatus,
  DisplayedShelf,
  LIBRARY_READING_FINISHED_EVENT,
  LibraryErrors,
  LibraryItem,
  ReadingProgressSource,
  ReadingStatus,
  Shelf,
} from '../../../../index';
import {
  DEFAULT_CLUB_ID,
  DEFAULT_CLUB_READING_ID,
  aBook,
  aReading,
} from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const READING_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const READING_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const MISSING_READING_ID = '99999999-9999-4999-8999-999999999999';
const NOW = new Date('2026-12-07T12:00:00.000Z');

describe('ChangeReadingStatus', () => {
  let repo: InMemoryLibraryItemRepository;
  let events: FakeEventPublisher;
  let useCase: ChangeReadingStatus;

  beforeEach(() => {
    repo = new InMemoryLibraryItemRepository();
    events = new FakeEventPublisher();
    useCase = new ChangeReadingStatus(repo, events, () => NOW);
  });

  test('pauses and resumes an open reading keeping progress and returning restore_reading undo', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 300,
            progress: { kind: 'page', value: 120 },
          }),
        ],
      }),
    );
    await repo.create(book);

    const paused = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      status: ReadingStatus.PAUSED,
    });

    expect(paused.isOk).toBe(true);
    expect(paused.instance).toEqual({
      bookId: book.id,
      displayedShelf: DisplayedShelf.PAUSED,
      undo: {
        kind: 'restore_reading',
        readingId: READING_1,
        status: ReadingStatus.READING,
        progress: { kind: 'page', value: 120 },
        finishedOn: null,
      },
    });
    expect(repo.only().readingById(READING_1)!.progress).toEqual({ kind: 'page', value: 120 });
    expect(events.published).toEqual([]);

    const resumed = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      status: ReadingStatus.READING,
    });

    expect(resumed.isOk).toBe(true);
    expect(resumed.instance.displayedShelf).toBe(DisplayedShelf.READING);
    expect(resumed.instance.undo).toEqual({
      kind: 'restore_reading',
      readingId: READING_1,
      status: ReadingStatus.PAUSED,
      progress: { kind: 'page', value: 120 },
      finishedOn: null,
    });
    expect(events.published).toEqual([]);
  });

  test('finishing a reading moves progress to end and publishes library.reading_finished', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 280,
            progress: { kind: 'page', value: 90 },
            clubId: DEFAULT_CLUB_ID,
            clubReadingId: DEFAULT_CLUB_READING_ID,
          }),
        ],
      }),
    );
    await repo.create(book);

    const out = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      status: ReadingStatus.FINISHED,
      finishedOn: '2026-12-07',
    });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      bookId: book.id,
      displayedShelf: DisplayedShelf.FINISHED,
      undo: {
        kind: 'restore_reading',
        readingId: READING_1,
        status: ReadingStatus.READING,
        progress: { kind: 'page', value: 90 },
        finishedOn: null,
      },
    });
    expect(repo.only().readingById(READING_1)!.progress).toEqual({ kind: 'page', value: 280 });
    expect(events.published).toEqual([
      {
        name: LIBRARY_READING_FINISHED_EVENT,
        occurredAt: NOW,
        payload: {
          accountId: OWNER_ID,
          workId: book.workId,
          readingId: READING_1,
          clubReadingId: DEFAULT_CLUB_READING_ID,
          finishedOn: '2026-12-07',
        },
      },
    ]);
  });

  test('reopening a finished reading clears finishedOn and does not publish finished event; already-finished stays silent', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.FINISHED,
            startedOn: '2026-11-01',
            finishedOn: '2026-11-25',
            progress: { kind: 'percent', value: 100 },
          }),
        ],
      }),
    );
    await repo.create(book);

    const stayFinished = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      status: ReadingStatus.FINISHED,
      finishedOn: '2026-11-26',
    });
    expect(stayFinished.isOk).toBe(true);
    expect(events.published).toEqual([]);

    const reopened = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      status: ReadingStatus.READING,
    });
    expect(reopened.isOk).toBe(true);
    expect(repo.only().readingById(READING_1)!.finishedOn).toBeUndefined();
    expect(reopened.instance.undo).toEqual({
      kind: 'restore_reading',
      readingId: READING_1,
      status: ReadingStatus.FINISHED,
      progress: { kind: 'percent', value: 100 },
      finishedOn: '2026-11-26',
    });
    expect(events.published).toEqual([]);
  });

  test('rejects missing finish date, invalid status, reopen conflicts, and shelf conflicts', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.FINISHED,
            startedOn: '2026-01-01',
            finishedOn: '2026-01-20',
          }),
          aReading({ id: READING_2, status: ReadingStatus.READING, startedOn: '2026-11-01' }),
        ],
      }),
    );
    await repo.create(book);

    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: READING_2, status: ReadingStatus.FINISHED })).errors,
    ).toEqual([LibraryErrors.READING_FINISH_DATE_REQUIRED]);
    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          readingId: READING_2,
          status: 'unknown' as ReadingStatus,
        })
      ).errors,
    ).toEqual([LibraryErrors.READING_STATUS_INVALID]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: READING_1, status: ReadingStatus.READING })).errors,
    ).toEqual([LibraryErrors.READING_REOPEN_NOT_ALLOWED]);

    const shelvedWithFinished = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: '22222222-2222-4222-8222-222222222229',
        shelf: Shelf.TO_READ,
        readings: [aReading({ id: MISSING_READING_ID, status: ReadingStatus.FINISHED, finishedOn: '2026-01-20' })],
      }),
    );
    await repo.create(shelvedWithFinished);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: MISSING_READING_ID, status: ReadingStatus.PAUSED }))
        .errors,
    ).toEqual([LibraryErrors.SHELF_WITH_OPEN_READING]);
  });

  test('missing or another account reading fails READING_NOT_FOUND; invalid ids fail INVALID_ID', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [aReading({ id: READING_1, status: ReadingStatus.READING, startedOn: '2026-11-01' })],
      }),
    );
    await repo.create(book);

    expect(
      (await useCase.execute({ accountId: OTHER_ACCOUNT_ID, readingId: READING_1, status: ReadingStatus.PAUSED }))
        .errors,
    ).toEqual([LibraryErrors.READING_NOT_FOUND]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: MISSING_READING_ID, status: ReadingStatus.PAUSED }))
        .errors,
    ).toEqual([LibraryErrors.READING_NOT_FOUND]);
    expect(
      (await useCase.execute({ accountId: 'bad', readingId: READING_1, status: ReadingStatus.PAUSED })).errors,
    ).toEqual(['INVALID_ID']);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: '', status: ReadingStatus.PAUSED })).errors,
    ).toEqual(['INVALID_ID']);
  });

  test('save failure stops before publishing; event publisher failure does not fail command', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [aReading({ id: READING_1, status: ReadingStatus.READING, startedOn: '2026-11-01' })],
      }),
    );
    await repo.create(book);

    repo.failOnSave = 'DB_ERROR';
    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          readingId: READING_1,
          status: ReadingStatus.FINISHED,
          finishedOn: '2026-12-07',
        })
      ).errors,
    ).toEqual(['DB_ERROR']);
    expect(events.published).toEqual([]);

    repo.failOnSave = undefined;
    events.shouldThrow = true;
    const ok = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      status: ReadingStatus.FINISHED,
      finishedOn: '2026-12-07',
    });
    expect(ok.isOk).toBe(true);
    expect(repo.only().readingById(READING_1)!.status).toBe(ReadingStatus.FINISHED);
  });

  test('finishing an open reading records a finish entry using the provided timeZone', async () => {
    const lateUtc = new Date('2026-12-08T01:30:00.000Z');
    const timedUseCase = new ChangeReadingStatus(repo, events, () => lateUtc);
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 300,
            progress: { kind: 'page', value: 120 },
          }),
        ],
      }),
    );
    await repo.create(book);

    const out = await timedUseCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      status: ReadingStatus.FINISHED,
      finishedOn: '2026-12-07',
      timeZone: 'Asia/Tokyo',
    });

    expect(out.isOk).toBe(true);
    expect(repo.only().pendingProgressEntries).toHaveLength(1);
    expect(repo.only().pendingProgressEntries[0]).toMatchObject({
      readingId: READING_1,
      progress: { kind: 'page', value: 300 },
      totalPages: 300,
      source: ReadingProgressSource.FINISH,
      recordedAt: lateUtc,
      localDate: '2026-12-08',
    });
  });
});
