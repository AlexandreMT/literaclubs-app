import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  DisplayedShelf,
  LIBRARY_PUBLIC_RATING_SET_EVENT,
  LibraryErrors,
  LibraryItem,
  NOTES_MAX_LENGTH,
  Reading,
  ReadingStatus,
  Shelf,
  Visibility,
} from '@literaclubs/library';
import { Result } from '@literaclubs/shared';
import { InProcessEventBus } from '../../../../../shared/events';
import { WorkEditionsPrisma } from '../../../../catalog';
import { LibraryItemPrisma } from '../../../provider/library-item.prisma';
import { LibraryReadingsController } from '../../library-readings.controller';

const ACCOUNT = '00000000-0000-4000-8000-000000000001';
const BOOK_ID = '00000000-0000-4000-8000-000000000002';
const WORK_ID = '00000000-0000-4000-8000-000000000003';
const READING_ID = '00000000-0000-4000-8000-000000000004';
const EDITION_ID = '00000000-0000-4000-8000-000000000005';
const RAW_PRISMA_TEXT =
  '\nInvalid `prisma.libraryItem.findFirst()` invocation: connection refused';

function createController(deps: {
  libraryItems?: Partial<LibraryItemPrisma>;
  workEditions?: Partial<WorkEditionsPrisma>;
  eventBus?: Partial<InProcessEventBus>;
}) {
  return new LibraryReadingsController(
    (deps.libraryItems ?? {}) as LibraryItemPrisma,
    (deps.workEditions ?? {}) as WorkEditionsPrisma,
    (deps.eventBus ?? { publishAll: jest.fn() }) as InProcessEventBus,
  );
}

function ownedBook(): LibraryItem {
  return LibraryItem.create({
    id: BOOK_ID,
    accountId: ACCOUNT,
    workId: WORK_ID,
    shelf: undefined,
    readings: [
      Reading.create({
        id: READING_ID,
        status: ReadingStatus.READING,
        totalPages: 250,
        startedOn: '2026-11-01',
        ratingVisibility: Visibility.PRIVATE,
      }),
    ],
    createdAt: new Date('2026-11-01T00:00:00.000Z'),
    updatedAt: new Date('2026-11-01T00:00:00.000Z'),
  });
}

describe('LibraryReadingsController', () => {
  let logError: jest.SpyInstance;

  beforeEach(() => {
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  test('PUT /library/readings/:readingId/status maps missing or unowned reading to 404 READING_NOT_FOUND', async () => {
    const controller = createController({
      libraryItems: {
        findByReadingId: jest.fn().mockResolvedValue(Result.ok(null)),
      },
    });

    const attempt = controller.changeStatus(
      READING_ID,
      { status: ReadingStatus.PAUSED },
      ACCOUNT,
    );

    await expect(attempt).rejects.toBeInstanceOf(NotFoundException);
    await expect(attempt).rejects.toMatchObject({
      response: { message: [LibraryErrors.READING_NOT_FOUND] },
    });
  });

  test('PUT /library/readings/:readingId/status rejects invalid status with 400 READING_STATUS_INVALID', async () => {
    const controller = createController({});

    const attempt = controller.changeStatus(
      READING_ID,
      { status: 'invalid' as ReadingStatus },
      ACCOUNT,
    );

    await expect(attempt).rejects.toBeInstanceOf(BadRequestException);
    await expect(attempt).rejects.toMatchObject({
      response: { message: [LibraryErrors.READING_STATUS_INVALID] },
    });
  });

  test('PUT /library/readings/:readingId/status turns infrastructure failures into logged 500', async () => {
    const controller = createController({
      libraryItems: {
        findByReadingId: jest
          .fn()
          .mockResolvedValue(Result.fail(RAW_PRISMA_TEXT)),
      },
    });

    const attempt = controller.changeStatus(
      READING_ID,
      { status: ReadingStatus.PAUSED },
      ACCOUNT,
    );

    await expect(attempt).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
  });

  test('PUT /library/readings/:readingId/status maps reopen conflict to 409', async () => {
    const controller = createController({
      libraryItems: {
        findByReadingId: jest
          .fn()
          .mockResolvedValue(
            Result.fail(LibraryErrors.READING_REOPEN_NOT_ALLOWED),
          ),
      },
    });

    const attempt = controller.changeStatus(
      READING_ID,
      { status: ReadingStatus.READING },
      ACCOUNT,
    );

    await expect(attempt).rejects.toBeInstanceOf(ConflictException);
    await expect(attempt).rejects.toMatchObject({
      response: { message: [LibraryErrors.READING_REOPEN_NOT_ALLOWED] },
    });
  });

  test('PUT /library/readings/:readingId/progress delegates valid progress and maps errors', async () => {
    const save = jest.fn().mockResolvedValue(Result.ok());
    const controller = createController({
      libraryItems: {
        findByReadingId: jest.fn().mockResolvedValue(Result.ok(ownedBook())),
        save,
      },
    });

    const ok = await controller.updateProgress(
      READING_ID,
      { kind: 'page', value: 80 },
      ACCOUNT,
    );
    expect(ok).toEqual({
      bookId: BOOK_ID,
      displayedShelf: DisplayedShelf.READING,
      undo: null,
    });
    expect(save).toHaveBeenCalledTimes(1);

    await expect(
      controller.updateProgress(
        READING_ID,
        { kind: 'percent', value: 120 },
        ACCOUNT,
      ),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: [LibraryErrors.PROGRESS_INVALID] },
    });

    const missingController = createController({
      libraryItems: {
        findByReadingId: jest.fn().mockResolvedValue(Result.ok(null)),
      },
    });
    await expect(
      missingController.updateProgress(
        READING_ID,
        { kind: 'page', value: 10 },
        ACCOUNT,
      ),
    ).rejects.toMatchObject({
      status: 404,
      response: { message: [LibraryErrors.READING_NOT_FOUND] },
    });
  });

  test('PATCH /library/readings/:readingId resolves edition, validates patch, and maps raw errors to 500', async () => {
    const save = jest.fn().mockResolvedValue(Result.ok());
    const controller = createController({
      libraryItems: {
        findByReadingId: jest.fn().mockResolvedValue(Result.ok(ownedBook())),
        save,
      },
      workEditions: {
        execute: jest.fn().mockResolvedValue(
          Result.ok([
            {
              editionId: EDITION_ID,
              workId: WORK_ID,
              title: 'Edition',
              pageCount: 310,
              format: 'physical',
              isDefault: false,
              unreviewed: false,
            },
          ]),
        ),
      },
    });

    const ok = await controller.updateReading(
      READING_ID,
      { editionId: EDITION_ID },
      ACCOUNT,
    );
    expect(ok).toEqual({
      bookId: BOOK_ID,
      displayedShelf: DisplayedShelf.READING,
      undo: null,
    });
    expect(save).toHaveBeenCalledTimes(1);

    const failingController = createController({
      libraryItems: {
        findByReadingId: jest
          .fn()
          .mockResolvedValue(Result.fail(RAW_PRISMA_TEXT)),
      },
    });
    await expect(
      failingController.updateReading(READING_ID, { totalPages: 100 }, ACCOUNT),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
  });

  test('PUT /library/readings/:readingId/notes returns void and validates NOTES_TOO_LONG / 404', async () => {
    const save = jest.fn().mockResolvedValue(Result.ok());
    const controller = createController({
      libraryItems: {
        findByReadingId: jest.fn().mockResolvedValue(Result.ok(ownedBook())),
        save,
      },
    });

    await expect(
      controller.updateNotes(READING_ID, { notes: 'Good chapter' }, ACCOUNT),
    ).resolves.toBeUndefined();
    expect(save).toHaveBeenCalledTimes(1);

    await expect(
      controller.updateNotes(
        READING_ID,
        { notes: 'x'.repeat(NOTES_MAX_LENGTH + 1) },
        ACCOUNT,
      ),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: [LibraryErrors.NOTES_TOO_LONG] },
    });

    const missingController = createController({
      libraryItems: {
        findByReadingId: jest.fn().mockResolvedValue(Result.ok(null)),
      },
    });
    await expect(
      missingController.updateNotes(READING_ID, { notes: null }, ACCOUNT),
    ).rejects.toMatchObject({
      status: 404,
      response: { message: [LibraryErrors.READING_NOT_FOUND] },
    });
  });

  test('DELETE /library/readings/:readingId removes only reading to to_read and maps missing to 404', async () => {
    const save = jest.fn().mockResolvedValue(Result.ok());
    const controller = createController({
      libraryItems: {
        findByReadingId: jest.fn().mockResolvedValue(Result.ok(ownedBook())),
        save,
      },
    });

    const out = await controller.deleteReading(READING_ID, ACCOUNT);
    expect(out).toEqual({
      bookId: BOOK_ID,
      displayedShelf: DisplayedShelf.TO_READ,
      undo: null,
    });
    expect(save.mock.calls[0]![0].shelf).toBe(Shelf.TO_READ);

    const missingController = createController({
      libraryItems: {
        findByReadingId: jest.fn().mockResolvedValue(Result.ok(null)),
      },
    });
    await expect(
      missingController.deleteReading(READING_ID, ACCOUNT),
    ).rejects.toMatchObject({
      status: 404,
      response: { message: [LibraryErrors.READING_NOT_FOUND] },
    });
  });

  test('PUT /library/readings/:readingId/rating saves rating, publishes public event, and maps errors', async () => {
    const save = jest.fn().mockResolvedValue(Result.ok());
    const publishAll = jest.fn().mockResolvedValue(undefined);
    const controller = createController({
      libraryItems: {
        findByReadingId: jest.fn().mockResolvedValue(Result.ok(ownedBook())),
        save,
      },
      eventBus: { publishAll },
    });

    await expect(
      controller.rateReading(
        READING_ID,
        { rating: 5, visibility: Visibility.PUBLIC },
        ACCOUNT,
      ),
    ).resolves.toBeUndefined();
    expect(save).toHaveBeenCalledTimes(1);
    expect(publishAll).toHaveBeenCalledWith([
      expect.objectContaining({
        name: LIBRARY_PUBLIC_RATING_SET_EVENT,
        payload: {
          accountId: ACCOUNT,
          workId: WORK_ID,
          readingId: READING_ID,
          rating: 5,
        },
      }),
    ]);

    await expect(
      controller.rateReading(
        READING_ID,
        { rating: 6, visibility: Visibility.PRIVATE },
        ACCOUNT,
      ),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: [LibraryErrors.RATING_INVALID] },
    });

    const failingController = createController({
      libraryItems: {
        findByReadingId: jest
          .fn()
          .mockResolvedValue(Result.fail(RAW_PRISMA_TEXT)),
      },
    });
    await expect(
      failingController.rateReading(
        READING_ID,
        { rating: 4, visibility: Visibility.PRIVATE },
        ACCOUNT,
      ),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
  });

  test('forwards X-Time-Zone to updateProgress, changeStatus, and updateReading', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-08T01:30:00.000Z'));
    try {
      const save = jest.fn().mockResolvedValue(Result.ok());
      const controller = createController({
        libraryItems: {
          findByReadingId: jest
            .fn()
            .mockImplementation(() => Promise.resolve(Result.ok(ownedBook()))),
          save,
        },
      });

      await controller.updateProgress(
        READING_ID,
        { kind: 'page', value: 80 },
        ACCOUNT,
        'Asia/Tokyo',
      );
      expect(save.mock.calls[0]![0].pendingProgressEntries[0]?.localDate).toBe(
        '2026-12-08',
      );

      await controller.changeStatus(
        READING_ID,
        { status: ReadingStatus.FINISHED, finishedOn: '2026-12-07' },
        ACCOUNT,
        'Asia/Tokyo',
      );
      expect(save.mock.calls[1]![0].pendingProgressEntries[0]?.localDate).toBe(
        '2026-12-08',
      );

      await controller.changeStatus(
        READING_ID,
        { status: ReadingStatus.FINISHED, finishedOn: '2026-12-07' },
        ACCOUNT,
        undefined,
      );
      expect(save.mock.calls[2]![0].pendingProgressEntries[0]?.localDate).toBe(
        '2026-12-07',
      );

      await controller.updateReading(
        READING_ID,
        { progress: { kind: 'page', value: 60 } },
        ACCOUNT,
        'Asia/Tokyo',
      );
      expect(save.mock.calls[3]![0].pendingProgressEntries[0]?.localDate).toBe(
        '2026-12-08',
      );
    } finally {
      jest.useRealTimers();
    }
  });
});
