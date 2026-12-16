import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  DisplayedShelf,
  isLibraryErrorCode,
  LIBRARY_BOOKS_PAGE_SIZE,
  LIBRARY_READING_FINISHED_EVENT,
  LibraryErrors,
  LibraryItem,
  type LibraryBooksRowsDTO,
  type LibraryShelvesDTO,
  OWNERSHIP_MAX_WORK_IDS,
  type OwnedWorkDTO,
  Reading,
  ReadingStatus,
  Shelf,
  type ShelfStatusDTO,
  Visibility,
} from '@literaclubs/library';
import { PartialDateErrors, Result } from '@literaclubs/shared';
import { InProcessEventBus } from '../../../../../shared/events';
import { WorkEditionsPrisma, WorkSummariesPrisma } from '../../../../catalog';
import { LibraryItemPrisma } from '../../../provider/library-item.prisma';
import {
  BookPagePrisma,
  LibraryBooksPrisma,
  LibraryShelvesPrisma,
  OwnedWorksPrisma,
  ShelfStatusPrisma,
} from '../../../provider/library-read.prisma';
import { LibraryBooksController } from '../../library-books.controller';
import { libraryExceptionOf } from '../../library-errors.http';
import type { AddBookBody, CreateReadingBody } from '../../library.request';

const ACCOUNT = '00000000-0000-4000-8000-000000000001';
const WORK_ID = '00000000-0000-4000-8000-000000000002';
const BOOK_ID = '00000000-0000-4000-8000-000000000003';
const RAW_PRISMA_TEXT =
  '\nInvalid `prisma.libraryItem.findFirst()` invocation: connection refused';

const emptyShelves = (year: number): LibraryShelvesDTO => ({
  reading: [],
  toReadSample: [],
  recentFinished: [],
  counts: {
    [DisplayedShelf.READING]: 0,
    [DisplayedShelf.PAUSED]: 0,
    [DisplayedShelf.TO_READ]: 0,
    [DisplayedShelf.WISHLIST]: 0,
    [DisplayedShelf.FINISHED]: 0,
    [DisplayedShelf.ABANDONED]: 0,
  },
  finishedThisYear: 0,
  year,
});

function createController(deps: {
  libraryItems?: Partial<LibraryItemPrisma>;
  shelvesPrisma?: Partial<LibraryShelvesPrisma>;
  booksPrisma?: Partial<LibraryBooksPrisma>;
  bookPagePrisma?: Partial<BookPagePrisma>;
  ownedWorks?: Partial<OwnedWorksPrisma>;
  shelfStatusPrisma?: Partial<ShelfStatusPrisma>;
  workSummaries?: Partial<WorkSummariesPrisma>;
  workEditions?: Partial<WorkEditionsPrisma>;
  eventBus?: Partial<InProcessEventBus>;
}) {
  return new LibraryBooksController(
    (deps.libraryItems ?? {}) as LibraryItemPrisma,
    (deps.shelvesPrisma ?? {}) as LibraryShelvesPrisma,
    (deps.booksPrisma ?? {}) as LibraryBooksPrisma,
    (deps.bookPagePrisma ?? {}) as BookPagePrisma,
    (deps.ownedWorks ?? {}) as OwnedWorksPrisma,
    (deps.shelfStatusPrisma ?? {}) as ShelfStatusPrisma,
    (deps.workSummaries ?? {}) as WorkSummariesPrisma,
    (deps.workEditions ?? {}) as WorkEditionsPrisma,
    (deps.eventBus ?? { publishAll: jest.fn() }) as InProcessEventBus,
  );
}

describe('libraryExceptionOf', () => {
  let logError: jest.SpyInstance;
  const logger = new Logger('LibraryBooksControllerTest');

  beforeEach(() => {
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  test.each([
    [LibraryErrors.BOOK_NOT_FOUND, NotFoundException],
    [LibraryErrors.READING_NOT_FOUND, NotFoundException],
    [LibraryErrors.QUOTE_NOT_FOUND, NotFoundException],
    [LibraryErrors.WORK_NOT_FOUND, NotFoundException],
    [LibraryErrors.BOOK_ALREADY_IN_LIBRARY, ConflictException],
    [LibraryErrors.OPEN_READING_EXISTS, ConflictException],
    [LibraryErrors.READING_REOPEN_NOT_ALLOWED, ConflictException],
    [LibraryErrors.SHELF_WITH_OPEN_READING, ConflictException],
    [LibraryErrors.CLUB_LINK_INVALID, BadRequestException],
    [LibraryErrors.EDITION_NOT_OF_WORK, BadRequestException],
    [LibraryErrors.ADD_CHOICE_INVALID, BadRequestException],
    [LibraryErrors.OWNERSHIP_TOO_MANY_WORKS, BadRequestException],
    ['INVALID_ID', BadRequestException],
    [PartialDateErrors.INVALID_PARTIAL_DATE, BadRequestException],
  ])('maps %s to its expected HTTP status', (code, expectedClass) => {
    const exception = libraryExceptionOf(logger, [code]);

    expect(exception).toBeInstanceOf(expectedClass);
    expect(exception.getResponse()).toEqual({ message: [code] });
    expect(logError).not.toHaveBeenCalled();
  });

  test('every LibraryErrors code maps to a 4xx exception, never 500', () => {
    for (const code of Object.values(LibraryErrors)) {
      expect(isLibraryErrorCode(code)).toBe(true);
      const exception = libraryExceptionOf(logger, [code]);
      expect(exception).not.toBeInstanceOf(InternalServerErrorException);
    }
  });

  test('includes optional details when provided', () => {
    const exception = libraryExceptionOf(
      logger,
      [LibraryErrors.BOOK_ALREADY_IN_LIBRARY],
      [{ bookId: BOOK_ID }],
    );

    expect(exception).toBeInstanceOf(ConflictException);
    expect(exception.getResponse()).toEqual({
      message: [LibraryErrors.BOOK_ALREADY_IN_LIBRARY],
      details: [{ bookId: BOOK_ID }],
    });
  });

  test('unknown error, mixed raw text, or empty errors map to logged 500 UNEXPECTED_ERROR', () => {
    for (const errors of [
      [RAW_PRISMA_TEXT],
      [LibraryErrors.BOOK_NOT_FOUND, RAW_PRISMA_TEXT],
      [],
    ]) {
      const exception = libraryExceptionOf(logger, errors);
      expect(exception).toBeInstanceOf(InternalServerErrorException);
      expect(exception.getResponse()).toEqual({
        message: ['UNEXPECTED_ERROR'],
      });
    }
    expect(logError).toHaveBeenCalledTimes(3);
  });
});

describe('LibraryBooksController', () => {
  let logError: jest.SpyInstance;

  beforeEach(() => {
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  test('GET /library passes current UTC year to GetLibraryShelves', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2027-01-01T01:00:00.000Z'));
    const executeShelves = jest
      .fn<Promise<Result<LibraryShelvesDTO>>, [string, number]>()
      .mockResolvedValue(Result.ok(emptyShelves(2027)));
    const executeSummaries = jest.fn();
    const controller = createController({
      shelvesPrisma: { execute: executeShelves },
      workSummaries: { execute: executeSummaries },
    });

    const response = await controller.getShelves(ACCOUNT);

    expect(executeShelves).toHaveBeenCalledWith(ACCOUNT, 2027);
    expect(response.year).toBe(2027);
  });

  test('POST /library/books maps BOOK_ALREADY_IN_LIBRARY to 409 with details: [{ bookId }]', async () => {
    const findByAccountAndWork = jest
      .fn()
      .mockResolvedValue(Result.ok({ id: BOOK_ID }));
    const executeOwned = jest
      .fn<Promise<Result<OwnedWorkDTO[]>>, [string, string[]]>()
      .mockResolvedValue(
        Result.ok([
          {
            workId: WORK_ID,
            bookId: BOOK_ID,
            displayedShelf: DisplayedShelf.TO_READ,
            hasFinishedReading: false,
          },
        ]),
      );
    const controller = createController({
      libraryItems: { findByAccountAndWork },
      ownedWorks: { execute: executeOwned },
    });

    const attempt = controller.addBook(
      { workId: WORK_ID.toUpperCase(), choice: 'to_read' } as AddBookBody,
      ACCOUNT,
    );

    await expect(attempt).rejects.toBeInstanceOf(ConflictException);
    await expect(attempt).rejects.toMatchObject({
      response: {
        message: [LibraryErrors.BOOK_ALREADY_IN_LIBRARY],
        details: [{ bookId: BOOK_ID }],
      },
    });
    expect(executeOwned).toHaveBeenCalledWith(ACCOUNT, [WORK_ID]);
  });

  test('POST /library/books turns a failed ownership lookup on duplicate into logged 500', async () => {
    const controller = createController({
      libraryItems: {
        findByAccountAndWork: jest
          .fn()
          .mockResolvedValue(Result.ok({ id: BOOK_ID })),
      },
      ownedWorks: {
        execute: jest.fn().mockResolvedValue(Result.fail(RAW_PRISMA_TEXT)),
      },
    });

    const attempt = controller.addBook(
      { workId: WORK_ID, choice: 'to_read' },
      ACCOUNT,
    );

    await expect(attempt).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
  });

  test('DELETE /library/books/:bookId maps missing or unowned book to 404 BOOK_NOT_FOUND', async () => {
    const controller = createController({
      libraryItems: {
        findById: jest.fn().mockResolvedValue(Result.ok(null)),
      },
    });

    const attempt = controller.removeBook(BOOK_ID, ACCOUNT);

    await expect(attempt).rejects.toBeInstanceOf(NotFoundException);
    await expect(attempt).rejects.toMatchObject({
      response: { message: [LibraryErrors.BOOK_NOT_FOUND] },
    });
  });

  test('GET /library/works/ownership handles empty, deduplication, >50 limit, and INVALID_ID', async () => {
    const executeOwned = jest
      .fn<Promise<Result<OwnedWorkDTO[]>>, [string, string[]]>()
      .mockResolvedValue(Result.ok([]));
    const controller = createController({
      ownedWorks: { execute: executeOwned },
    });

    expect(await controller.getWorksOwnership(undefined, ACCOUNT)).toEqual([]);
    expect(await controller.getWorksOwnership('  ,  ', ACCOUNT)).toEqual([]);
    expect(executeOwned).not.toHaveBeenCalled();

    await controller.getWorksOwnership(
      ` ${WORK_ID.toUpperCase()} , ${WORK_ID} , ${BOOK_ID} `,
      ACCOUNT,
    );
    expect(executeOwned).toHaveBeenCalledWith(ACCOUNT, [WORK_ID, BOOK_ID]);

    const fiftyIds = Array.from(
      { length: OWNERSHIP_MAX_WORK_IDS },
      (_, index) =>
        `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    );
    await controller.getWorksOwnership(
      [...fiftyIds, fiftyIds[0]].join(','),
      ACCOUNT,
    );
    expect(executeOwned).toHaveBeenLastCalledWith(ACCOUNT, fiftyIds);

    const tooMany = [...fiftyIds, '00000000-0000-4000-8000-000000000099'].join(
      ',',
    );
    await expect(
      controller.getWorksOwnership(tooMany, ACCOUNT),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: [LibraryErrors.OWNERSHIP_TOO_MANY_WORKS] },
    });

    await expect(
      controller.getWorksOwnership(`${WORK_ID},not-a-uuid`, ACCOUNT),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: ['INVALID_ID'] },
    });

    await expect(
      controller.getWorksOwnership(
        { bad: 'object' } as unknown as string,
        ACCOUNT,
      ),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: ['INVALID_ID'] },
    });
  });

  test('GET /library/works/:workId/shelf-status answers the body, 204 when the work is not in the library, 400 on a bad id', async () => {
    const status: ShelfStatusDTO = {
      bookId: BOOK_ID,
      displayedShelf: DisplayedShelf.READING,
      reading: {
        status: ReadingStatus.READING,
        progressPercent: 25,
        updatedAt: '2026-12-01T10:00:00.000Z',
      },
    };
    const execute = jest
      .fn<Promise<Result<ShelfStatusDTO | null>>, [string, string]>()
      .mockResolvedValueOnce(Result.ok(status))
      .mockResolvedValueOnce(Result.ok(null));
    const controller = createController({ shelfStatusPrisma: { execute } });
    const res = { status: jest.fn() } as unknown as Parameters<
      LibraryBooksController['getShelfStatus']
    >[2];

    expect(await controller.getShelfStatus(WORK_ID, ACCOUNT, res)).toEqual(
      status,
    );
    expect(res.status).not.toHaveBeenCalled();
    expect(execute).toHaveBeenCalledWith(ACCOUNT, WORK_ID);

    expect(
      await controller.getShelfStatus(WORK_ID, ACCOUNT, res),
    ).toBeUndefined();
    expect(res.status).toHaveBeenCalledWith(204);

    await expect(
      controller.getShelfStatus('not-a-uuid', ACCOUNT, res),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: ['INVALID_ID'] },
    });
  });

  test('PUT /library/books/:bookId/shelf maps missing book to 404 and invalid shelf to 400', async () => {
    const controller = createController({
      libraryItems: {
        findById: jest.fn().mockResolvedValue(Result.ok(null)),
      },
    });

    await expect(
      controller.moveToShelf(BOOK_ID, { shelf: Shelf.WISHLIST }, ACCOUNT),
    ).rejects.toMatchObject({
      status: 404,
      response: { message: [LibraryErrors.BOOK_NOT_FOUND] },
    });

    await expect(
      controller.moveToShelf(
        BOOK_ID,
        { shelf: 'invalid' as unknown as Shelf },
        ACCOUNT,
      ),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: [LibraryErrors.SHELF_INVALID] },
    });
  });

  test('POST /library/books/:bookId/readings rejects invalid kind and delegates start/read', async () => {
    const controller = createController({
      libraryItems: {
        findById: jest.fn().mockResolvedValue(Result.ok(null)),
      },
    });

    await expect(
      controller.createReading(
        BOOK_ID,
        { kind: 'reread' } as unknown as CreateReadingBody,
        ACCOUNT,
      ),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: [LibraryErrors.ADD_CHOICE_INVALID] },
    });

    await expect(
      controller.createReading(BOOK_ID, { kind: 'start' }, ACCOUNT),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: [LibraryErrors.READING_START_REQUIRED] },
    });

    await expect(
      controller.createReading(BOOK_ID, { kind: 'read' }, ACCOUNT),
    ).rejects.toMatchObject({
      status: 404,
      response: { message: [LibraryErrors.BOOK_NOT_FOUND] },
    });

    await expect(
      controller.createReading(
        BOOK_ID,
        { kind: 'past', finishedOn: '2019-05' },
        ACCOUNT,
      ),
    ).rejects.toMatchObject({
      status: 404,
      response: { message: [LibraryErrors.BOOK_NOT_FOUND] },
    });

    await expect(
      controller.createReading(
        BOOK_ID,
        { kind: 'past', finishedOn: '2019' },
        ACCOUNT,
      ),
    ).rejects.toMatchObject({
      status: 404,
      response: { message: [LibraryErrors.BOOK_NOT_FOUND] },
    });

    const shelvedBook = LibraryItem.create({
      id: BOOK_ID,
      accountId: ACCOUNT,
      workId: WORK_ID,
      shelf: Shelf.TO_READ,
      readings: [],
      createdAt: new Date('2026-11-01T00:00:00.000Z'),
      updatedAt: new Date('2026-11-01T00:00:00.000Z'),
    });
    const save = jest.fn().mockResolvedValue(Result.ok());
    const publishAll = jest.fn().mockResolvedValue(undefined);
    const pastController = createController({
      libraryItems: {
        findById: jest.fn().mockResolvedValue(Result.ok(shelvedBook)),
        save,
      },
      eventBus: { publishAll },
    });

    const pastOut = await pastController.createReading(
      BOOK_ID,
      { kind: 'past', finishedOn: '2019-05' },
      ACCOUNT,
    );
    expect(pastOut).toEqual({
      bookId: BOOK_ID,
      displayedShelf: DisplayedShelf.TO_READ,
      undo: null,
    });
    expect(save).toHaveBeenCalledTimes(1);
    expect(publishAll).toHaveBeenCalledWith([
      expect.objectContaining({
        name: LIBRARY_READING_FINISHED_EVENT,
        payload: expect.objectContaining({
          accountId: ACCOUNT,
          workId: WORK_ID,
          finishedOn: '2019-05',
        }),
      }),
    ]);
  });

  test('POST /library/books/:bookId/undo rejects invalid undo and turns raw failures into logged 500', async () => {
    const controller = createController({
      libraryItems: {
        findById: jest.fn().mockResolvedValue(Result.fail(RAW_PRISMA_TEXT)),
      },
    });

    await expect(
      controller.undoChange(BOOK_ID, { undo: { kind: 'bogus' } }, ACCOUNT),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: [LibraryErrors.UNDO_INVALID] },
    });

    await expect(
      controller.undoChange(
        BOOK_ID,
        { undo: { kind: 'restore_shelf', shelf: Shelf.TO_READ } },
        ACCOUNT,
      ),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
  });

  test('POST /library/books/:bookId/undo forwards X-Time-Zone when restoring progress', async () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-08T01:30:00.000Z'));
    try {
      const readingId = '00000000-0000-4000-8000-000000000009';
      const finishedBook = LibraryItem.create({
        id: BOOK_ID,
        accountId: ACCOUNT,
        workId: WORK_ID,
        readings: [
          Reading.create({
            id: readingId,
            status: ReadingStatus.FINISHED,
            totalPages: 250,
            startedOn: '2026-11-01',
            finishedOn: '2026-12-07',
            progress: { kind: 'page', value: 250 },
            ratingVisibility: Visibility.PRIVATE,
          }),
        ],
        createdAt: new Date('2026-11-01T00:00:00.000Z'),
        updatedAt: new Date('2026-12-07T00:00:00.000Z'),
      });
      const save = jest.fn().mockResolvedValue(Result.ok());
      const controller = createController({
        libraryItems: {
          findById: jest.fn().mockResolvedValue(Result.ok(finishedBook)),
          save,
        },
      });

      await controller.undoChange(
        BOOK_ID,
        {
          undo: {
            kind: 'restore_reading',
            readingId,
            status: ReadingStatus.READING,
            progress: { kind: 'page', value: 90 },
            finishedOn: null,
          },
        },
        ACCOUNT,
        'Asia/Tokyo',
      );

      expect(save.mock.calls[0]![0].pendingProgressEntries[0]?.localDate).toBe(
        '2026-12-08',
      );
    } finally {
      jest.useRealTimers();
    }
  });

  test('GET /library/books parses query params, defaults page to 1, validates inputs, and maps query failures', async () => {
    const emptyRows: LibraryBooksRowsDTO = {
      items: [],
      page: 1,
      pageSize: LIBRARY_BOOKS_PAGE_SIZE,
      total: 0,
      counts: {
        [DisplayedShelf.READING]: 0,
        [DisplayedShelf.PAUSED]: 0,
        [DisplayedShelf.TO_READ]: 0,
        [DisplayedShelf.WISHLIST]: 0,
        [DisplayedShelf.FINISHED]: 0,
        [DisplayedShelf.ABANDONED]: 0,
      },
      years: [],
    };
    const executeBooks = jest.fn().mockResolvedValue(Result.ok(emptyRows));
    const controller = createController({
      booksPrisma: { execute: executeBooks },
      workSummaries: { execute: jest.fn() },
    });

    await controller.listBooks({}, ACCOUNT);
    expect(executeBooks).toHaveBeenCalledWith({
      accountId: ACCOUNT,
      shelf: undefined,
      year: undefined,
      page: 1,
      pageSize: LIBRARY_BOOKS_PAGE_SIZE,
    });

    await controller.listBooks(
      { shelf: DisplayedShelf.PAUSED, year: '2026', page: '3' },
      ACCOUNT,
    );
    expect(executeBooks).toHaveBeenLastCalledWith({
      accountId: ACCOUNT,
      shelf: DisplayedShelf.PAUSED,
      year: 2026,
      page: 3,
      pageSize: LIBRARY_BOOKS_PAGE_SIZE,
    });

    await expect(
      controller.listBooks({ shelf: 'bogus' as DisplayedShelf }, ACCOUNT),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: [LibraryErrors.SHELF_INVALID] },
    });

    await expect(
      controller.listBooks({ year: 'not-a-year' }, ACCOUNT),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: [PartialDateErrors.INVALID_PARTIAL_DATE] },
    });

    await expect(
      controller.listBooks({ page: '0' }, ACCOUNT),
    ).rejects.toMatchObject({
      status: 400,
      response: { message: ['INVALID_POSITIVE_INTEGER'] },
    });

    executeBooks.mockResolvedValueOnce(Result.fail(RAW_PRISMA_TEXT));
    await expect(controller.listBooks({}, ACCOUNT)).rejects.toBeInstanceOf(
      InternalServerErrorException,
    );
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
  });

  test('GET /library/books/:bookId parses reading query param, maps 404/400, and turns raw failures into logged 500', async () => {
    const executeBookPage = jest.fn().mockResolvedValue(Result.ok(null));
    const controller = createController({
      bookPagePrisma: { execute: executeBookPage },
      workSummaries: { execute: jest.fn() },
    });

    await expect(
      controller.getBookPage(BOOK_ID, {}, ACCOUNT),
    ).rejects.toMatchObject({
      status: 404,
      response: { message: [LibraryErrors.BOOK_NOT_FOUND] },
    });
    expect(executeBookPage).toHaveBeenCalledWith(ACCOUNT, BOOK_ID);

    await expect(
      controller.getBookPage(BOOK_ID, { reading: '  ' }, ACCOUNT),
    ).rejects.toMatchObject({
      status: 404,
      response: { message: [LibraryErrors.BOOK_NOT_FOUND] },
    });

    for (const bad of ['0', '-2', 'abc', '1.5', '1e2']) {
      await expect(
        controller.getBookPage(BOOK_ID, { reading: bad }, ACCOUNT),
      ).rejects.toMatchObject({
        status: 400,
        response: { message: [LibraryErrors.READING_NUMBER_INVALID] },
      });
    }

    executeBookPage.mockResolvedValueOnce(Result.fail(RAW_PRISMA_TEXT));
    await expect(
      controller.getBookPage(BOOK_ID, { reading: '1' }, ACCOUNT),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
  });
});
