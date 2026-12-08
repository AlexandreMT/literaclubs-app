import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { LibraryErrors, ReadingStatus } from '@literaclubs/library';
import { Result } from '@literaclubs/shared';
import { InProcessEventBus } from '../../../../../shared/events';
import { LibraryItemPrisma } from '../../../provider/library-item.prisma';
import { LibraryReadingsController } from '../../library-readings.controller';

const ACCOUNT = '00000000-0000-4000-8000-000000000001';
const READING_ID = '00000000-0000-4000-8000-000000000004';
const RAW_PRISMA_TEXT =
  '\nInvalid `prisma.libraryItem.findFirst()` invocation: connection refused';

function createController(deps: {
  libraryItems?: Partial<LibraryItemPrisma>;
  eventBus?: Partial<InProcessEventBus>;
}) {
  return new LibraryReadingsController(
    (deps.libraryItems ?? {}) as LibraryItemPrisma,
    (deps.eventBus ?? { publishAll: jest.fn() }) as InProcessEventBus,
  );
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
});
