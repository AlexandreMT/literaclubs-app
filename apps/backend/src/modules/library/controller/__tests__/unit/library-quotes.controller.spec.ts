import {
  BadRequestException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
  LibraryErrors,
  LibraryItem,
  Quote,
  Reading,
  ReadingStatus,
  Visibility,
} from '@literaclubs/library';
import { Result } from '@literaclubs/shared';
import { InProcessEventBus } from '../../../../../shared/events';
import { LibraryItemPrisma } from '../../../provider/library-item.prisma';
import { QuotePrisma } from '../../../provider/quote.prisma';
import { LibraryQuotesController } from '../../library-quotes.controller';

const ACCOUNT = '00000000-0000-4000-8000-000000000001';
const BOOK_ID = '00000000-0000-4000-8000-000000000002';
const WORK_ID = '00000000-0000-4000-8000-000000000003';
const READING_ID = '00000000-0000-4000-8000-000000000004';
const QUOTE_ID = '00000000-0000-4000-8000-000000000005';
const RAW_PRISMA_TEXT =
  '\nInvalid `prisma.quote.upsert()` invocation: connection refused';

function createController(deps: {
  libraryItems?: Partial<LibraryItemPrisma>;
  quotes?: Partial<QuotePrisma>;
  eventBus?: Partial<InProcessEventBus>;
}) {
  return new LibraryQuotesController(
    (deps.libraryItems ?? {}) as LibraryItemPrisma,
    (deps.quotes ?? {}) as QuotePrisma,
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

function ownedQuote(): Quote {
  const now = new Date('2026-11-01T00:00:00.000Z');
  return Quote.create({
    id: QUOTE_ID,
    accountId: ACCOUNT,
    libraryItemId: BOOK_ID,
    readingId: READING_ID,
    text: 'Capitu tinha olhos de ressaca.',
    page: 64,
    visibility: Visibility.PRIVATE,
    createdAt: now,
    updatedAt: now,
  });
}

describe('LibraryQuotesController', () => {
  let logError: jest.SpyInstance;

  beforeEach(() => {
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  test('POST /library/books/:bookId/quotes saves quote, publishes public event, and maps errors', async () => {
    const saveQuote = jest.fn().mockResolvedValue(Result.ok());
    const publishAll = jest.fn().mockResolvedValue(undefined);
    const controller = createController({
      libraryItems: {
        findById: jest.fn().mockResolvedValue(Result.ok(ownedBook())),
      },
      quotes: { save: saveQuote },
      eventBus: { publishAll },
    });

    const out = await controller.saveQuote(
      BOOK_ID,
      {
        readingId: READING_ID,
        text: 'Olhos de ressaca',
        page: 64,
        visibility: Visibility.PUBLIC,
      },
      ACCOUNT,
    );
    expect(out).toEqual({ quoteId: expect.any(String) });
    expect(saveQuote).toHaveBeenCalledTimes(1);
    expect(publishAll).toHaveBeenCalledWith([
      expect.objectContaining({
        name: LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
        payload: {
          accountId: ACCOUNT,
          workId: WORK_ID,
          quoteId: out.quoteId,
        },
      }),
    ]);

    await expect(
      controller.saveQuote(
        BOOK_ID,
        {
          readingId: READING_ID,
          text: 'Over total',
          page: 251,
          visibility: Visibility.PRIVATE,
        },
        ACCOUNT,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    const failingController = createController({
      libraryItems: {
        findById: jest.fn().mockResolvedValue(Result.fail(RAW_PRISMA_TEXT)),
      },
    });
    await expect(
      failingController.saveQuote(
        BOOK_ID,
        { text: 'Valid', page: 10, visibility: Visibility.PRIVATE },
        ACCOUNT,
      ),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
  });

  test('PATCH / DELETE / POST restore map missing quote to 404 and raw failures to logged 500', async () => {
    const missing = createController({
      quotes: { findById: jest.fn().mockResolvedValue(Result.ok(null)) },
    });

    await expect(
      missing.updateQuote(QUOTE_ID, { text: 'Updated' }, ACCOUNT),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(missing.deleteQuote(QUOTE_ID, ACCOUNT)).rejects.toMatchObject({
      status: 404,
      response: { message: [LibraryErrors.QUOTE_NOT_FOUND] },
    });
    await expect(missing.restoreQuote(QUOTE_ID, ACCOUNT)).rejects.toMatchObject(
      {
        status: 404,
        response: { message: [LibraryErrors.QUOTE_NOT_FOUND] },
      },
    );

    const saveFail = createController({
      quotes: {
        findById: jest.fn().mockResolvedValue(Result.ok(ownedQuote())),
        save: jest.fn().mockResolvedValue(Result.fail(RAW_PRISMA_TEXT)),
      },
      libraryItems: {
        findById: jest.fn().mockResolvedValue(Result.ok(ownedBook())),
      },
    });
    await expect(
      saveFail.updateQuote(QUOTE_ID, { page: 70 }, ACCOUNT),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    await expect(
      saveFail.deleteQuote(QUOTE_ID, ACCOUNT),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    expect(logError).toHaveBeenCalledTimes(2);
  });
});
