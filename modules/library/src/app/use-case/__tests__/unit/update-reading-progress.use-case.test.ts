import {
  DisplayedShelf,
  LibraryErrors,
  LibraryItem,
  type ProgressValue,
  ReadingProgressSource,
  ReadingStatus,
  UpdateReadingProgress,
} from '../../../../index';
import { aBook, aReading } from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const READING_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const MISSING_READING_ID = '88888888-8888-4888-8888-888888888888';
const EARLIER = new Date('2026-11-01T10:00:00.000Z');
const NOW = new Date('2026-12-07T12:00:00.000Z');

describe('UpdateReadingProgress', () => {
  let repo: InMemoryLibraryItemRepository;
  let useCase: UpdateReadingProgress;

  beforeEach(() => {
    repo = new InMemoryLibraryItemRepository();
    useCase = new UpdateReadingProgress(repo, () => NOW);
  });

  test('updates page and percent progress on an owned reading without changing statusChangedAt', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 320,
            statusChangedAt: EARLIER,
          }),
        ],
        updatedAt: EARLIER,
      }),
    );
    await repo.create(book);

    const pageResult = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      progress: { kind: 'page', value: 145 },
    });

    expect(pageResult.isOk).toBe(true);
    expect(pageResult.instance).toEqual({
      bookId: book.id,
      displayedShelf: DisplayedShelf.READING,
      undo: null,
    });
    expect(repo.only().readingById(READING_1)!.progress).toEqual({ kind: 'page', value: 145 });
    expect(repo.only().readingById(READING_1)!.statusChangedAt).toEqual(EARLIER);
    expect(repo.only().updatedAt).toEqual(NOW);

    const percentResult = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      progress: { kind: 'percent', value: 60 },
    });

    expect(percentResult.isOk).toBe(true);
    expect(repo.only().readingById(READING_1)!.progress).toEqual({ kind: 'percent', value: 60 });
  });

  test('rejects page over total or page without totalPages and saves nothing', async () => {
    const withTotal = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({
            id: READING_1,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: 200,
            progress: { kind: 'page', value: 50 },
          }),
        ],
      }),
    );
    await repo.create(withTotal);

    const over = await useCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      progress: { kind: 'page', value: 201 },
    });
    expect(over.errors).toEqual([LibraryErrors.PROGRESS_PAGE_OVER_TOTAL]);
    expect(repo.only().readingById(READING_1)!.progress).toEqual({ kind: 'page', value: 50 });

    const reading2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    const withoutTotal = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: '22222222-2222-4222-8222-222222222229',
        readings: [
          aReading({
            id: reading2,
            status: ReadingStatus.PAUSED,
            startedOn: '2026-11-01',
            totalPages: undefined,
          }),
        ],
      }),
    );
    await repo.create(withoutTotal);

    const needsTotal = await useCase.execute({
      accountId: OWNER_ID,
      readingId: reading2,
      progress: { kind: 'page', value: 10 },
    });
    expect(needsTotal.errors).toEqual([LibraryErrors.PROGRESS_PAGE_NEEDS_TOTAL]);
    expect((await repo.findByReadingId(reading2)).instance!.readingById(reading2)!.progress).toBeUndefined();
  });

  test('rejects invalid progress values, missing/unowned readings, and invalid ids', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({ id: READING_1, status: ReadingStatus.READING, startedOn: '2026-11-01', totalPages: 200 }),
        ],
      }),
    );
    await repo.create(book);

    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: READING_1, progress: { kind: 'percent', value: 101 } }))
        .errors,
    ).toEqual([LibraryErrors.PROGRESS_INVALID]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: READING_1, progress: { kind: 'page', value: -1 } }))
        .errors,
    ).toEqual([LibraryErrors.PROGRESS_INVALID]);
    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          readingId: READING_1,
          progress: { kind: 'chapter', value: 2 } as unknown as ProgressValue,
        })
      ).errors,
    ).toEqual([LibraryErrors.PROGRESS_INVALID]);

    expect(
      (
        await useCase.execute({
          accountId: OTHER_ACCOUNT_ID,
          readingId: READING_1,
          progress: { kind: 'percent', value: 10 },
        })
      ).errors,
    ).toEqual([LibraryErrors.READING_NOT_FOUND]);
    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          readingId: MISSING_READING_ID,
          progress: { kind: 'percent', value: 10 },
        })
      ).errors,
    ).toEqual([LibraryErrors.READING_NOT_FOUND]);
    expect(
      (await useCase.execute({ accountId: 'bad', readingId: READING_1, progress: { kind: 'percent', value: 10 } }))
        .errors,
    ).toEqual(['INVALID_ID']);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: '', progress: { kind: 'percent', value: 10 } })).errors,
    ).toEqual(['INVALID_ID']);
  });

  test('propagates repository save failures', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({ id: READING_1, status: ReadingStatus.READING, startedOn: '2026-11-01', totalPages: 200 }),
        ],
      }),
    );
    await repo.create(book);

    repo.failOnSave = 'DB_ERROR';
    expect(
      (await useCase.execute({ accountId: OWNER_ID, readingId: READING_1, progress: { kind: 'page', value: 20 } }))
        .errors,
    ).toEqual(['DB_ERROR']);
  });

  test('computes localDate from timeZone and falls back to America/Sao_Paulo when missing or invalid', async () => {
    const lateUtc = new Date('2026-12-08T01:30:00.000Z');
    const timedUseCase = new UpdateReadingProgress(repo, () => lateUtc);
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({ id: READING_1, status: ReadingStatus.READING, startedOn: '2026-11-01', totalPages: 300 }),
        ],
      }),
    );
    await repo.create(book);

    await timedUseCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      progress: { kind: 'page', value: 50 },
      timeZone: 'Asia/Tokyo',
    });
    expect(repo.only().pendingProgressEntries.at(-1)).toMatchObject({
      source: ReadingProgressSource.UPDATE,
      progress: { kind: 'page', value: 50 },
      recordedAt: lateUtc,
      localDate: '2026-12-08',
    });

    await timedUseCase.execute({
      accountId: OWNER_ID,
      readingId: READING_1,
      progress: { kind: 'page', value: 75 },
      timeZone: 'Invalid/Zone',
    });
    expect(repo.only().pendingProgressEntries.at(-1)).toMatchObject({
      source: ReadingProgressSource.UPDATE,
      progress: { kind: 'page', value: 75 },
      localDate: '2026-12-07',
    });
  });
});
