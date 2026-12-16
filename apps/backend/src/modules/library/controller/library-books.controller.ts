import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiExtraModels,
  ApiHeader,
  ApiInternalServerErrorResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  AddBookToLibrary,
  DisplayedShelf,
  GetBookPage,
  GetLibraryShelves,
  GetShelfStatus,
  LibraryErrors,
  ListLibraryBooks,
  MarkBookRead,
  MoveBookToShelf,
  OWNERSHIP_MAX_WORK_IDS,
  RecordPastReading,
  RemoveBookFromLibrary,
  StartReading,
  UndoLibraryChange,
} from '@literaclubs/library';
import {
  Id,
  PartialDate,
  PartialDateErrors,
  PositiveInteger,
  Result,
} from '@literaclubs/shared';
import type { Response } from 'express';
import { ClientTimeZone, CurrentUser } from '../../../shared/decorators';
import { ApiErrorResponse } from '../../../shared/errors';
import { InProcessEventBus } from '../../../shared/events';
import { WorkEditionsPrisma, WorkSummariesPrisma } from '../../catalog';
import { LibraryItemPrisma } from '../provider/library-item.prisma';
import {
  BookPagePrisma,
  LibraryBooksPrisma,
  LibraryShelvesPrisma,
  OwnedWorksPrisma,
  ShelfStatusPrisma,
} from '../provider/library-read.prisma';
import { libraryExceptionOf, unwrapLibraryResult } from './library-errors.http';
import {
  AddBookBody,
  BookPageQueryParams,
  CreateReadingBody,
  ListLibraryBooksQueryParams,
  MoveBookToShelfBody,
  UndoLibraryChangeBody,
} from './library.request';
import {
  BookPageResponse,
  LibraryBooksResponse,
  LibraryChangeResponse,
  LibraryShelvesResponse,
  OwnedWorkResponse,
  RemoveReadingUndoResponse,
  RestoreReadingUndoResponse,
  RestoreShelfUndoResponse,
  ShelfStatusResponse,
} from './library.response';

function parseWorkIdsQuery(raw: unknown): Result<string[]> {
  if (raw === undefined || raw === null) {
    return Result.ok([]);
  }
  const parts = Array.isArray(raw) ? raw : [raw];
  if (!parts.every((part): part is string => typeof part === 'string')) {
    return Result.fail('INVALID_ID');
  }
  const tokens = parts
    .flatMap((part) => part.split(','))
    .map((part) => part.trim().toLowerCase())
    .filter((part) => part.length > 0);
  const unique = [...new Set(tokens)];
  if (unique.length === 0) {
    return Result.ok([]);
  }
  if (unique.length > OWNERSHIP_MAX_WORK_IDS) {
    return Result.fail(LibraryErrors.OWNERSHIP_TOO_MANY_WORKS);
  }
  const parsed = Result.combine(unique.map((id) => Id.tryCreate(id)));
  if (parsed.isFailure) {
    return Result.fail([...new Set(parsed.errors ?? [])]);
  }
  return Result.ok(parsed.instance.map((id) => id.value));
}

const DISPLAYED_SHELVES: readonly string[] = Object.values(DisplayedShelf);

function parseShelfQuery(raw: unknown): Result<DisplayedShelf | undefined> {
  if (raw === undefined || raw === null || raw === '') {
    return Result.ok(undefined);
  }
  if (typeof raw !== 'string' || !DISPLAYED_SHELVES.includes(raw)) {
    return Result.fail(LibraryErrors.SHELF_INVALID);
  }
  return Result.ok(raw as DisplayedShelf);
}

function parseYearQuery(raw: unknown): Result<number | undefined> {
  if (raw === undefined || raw === null || raw === '') {
    return Result.ok(undefined);
  }
  if (typeof raw === 'number') {
    if (Number.isInteger(raw) && raw >= 1000 && raw <= 9999) {
      return Result.ok(raw);
    }
    return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
  }
  if (typeof raw !== 'string') {
    return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
  }
  const trimmed = raw.trim();
  if (!/^\d{4}$/.test(trimmed)) {
    return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
  }
  const parsed = PartialDate.tryCreate(trimmed);
  if (parsed.isFailure || parsed.instance.precision !== 'year') {
    return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
  }
  return Result.ok(parsed.instance.year);
}

function parsePageQuery(raw: unknown): Result<number> {
  if (raw === undefined || raw === null || raw === '') {
    return Result.ok(1);
  }
  let candidate: number;
  if (typeof raw === 'number') {
    candidate = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) {
      return Result.fail('INVALID_POSITIVE_INTEGER');
    }
    candidate = Number(trimmed);
  } else {
    return Result.fail('INVALID_POSITIVE_INTEGER');
  }
  if (!Number.isSafeInteger(candidate)) {
    return Result.fail('INVALID_POSITIVE_INTEGER');
  }
  const parsed = PositiveInteger.tryCreate(candidate);
  return parsed.isFailure ? parsed.withFail : Result.ok(parsed.instance.value);
}

function parseBooksQuery(
  params: ListLibraryBooksQueryParams | undefined,
): Result<{
  shelf?: DisplayedShelf;
  year?: number;
  page: number;
}> {
  const shelf = parseShelfQuery(params?.shelf);
  const year = parseYearQuery(params?.year);
  const page = parsePageQuery(params?.page);
  const combined = Result.combine([shelf, year, page]);
  if (combined.isFailure) {
    return Result.fail(combined.errors ?? []);
  }
  return Result.ok({
    shelf: shelf.instance ?? undefined,
    year: year.instance ?? undefined,
    page: page.instance,
  });
}

function parseReadingNumberQuery(raw: unknown): Result<number | undefined> {
  if (raw === undefined || raw === null || raw === '') {
    return Result.ok(undefined);
  }
  if (typeof raw === 'number') {
    if (Number.isSafeInteger(raw) && raw >= 1) {
      return Result.ok(raw);
    }
    return Result.fail(LibraryErrors.READING_NUMBER_INVALID);
  }
  if (typeof raw !== 'string') {
    return Result.fail(LibraryErrors.READING_NUMBER_INVALID);
  }
  const trimmed = raw.trim();
  if (trimmed === '') {
    return Result.ok(undefined);
  }
  if (!/^\d+$/.test(trimmed)) {
    return Result.fail(LibraryErrors.READING_NUMBER_INVALID);
  }
  const candidate = Number(trimmed);
  if (!Number.isSafeInteger(candidate) || candidate < 1) {
    return Result.fail(LibraryErrors.READING_NUMBER_INVALID);
  }
  return Result.ok(candidate);
}

@ApiTags('library')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: ApiErrorResponse,
  description: 'Missing or invalid token',
})
@ApiInternalServerErrorResponse({
  type: ApiErrorResponse,
  description:
    'UNEXPECTED_ERROR: any failure that is no library error code (a database error, say), logged on the server',
})
@ApiExtraModels(
  RestoreReadingUndoResponse,
  RemoveReadingUndoResponse,
  RestoreShelfUndoResponse,
)
@Controller('library')
export class LibraryBooksController {
  private readonly logger = new Logger(LibraryBooksController.name);

  constructor(
    private readonly libraryItems: LibraryItemPrisma,
    private readonly shelvesPrisma: LibraryShelvesPrisma,
    private readonly booksPrisma: LibraryBooksPrisma,
    private readonly bookPagePrisma: BookPagePrisma,
    private readonly ownedWorks: OwnedWorksPrisma,
    private readonly shelfStatusPrisma: ShelfStatusPrisma,
    private readonly workSummaries: WorkSummariesPrisma,
    private readonly workEditions: WorkEditionsPrisma,
    private readonly eventBus: InProcessEventBus,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      'Read the signed-in member shelves: active readings, to-read sample, recent finished, shelf counts and yearly finished count',
  })
  @ApiOkResponse({ type: LibraryShelvesResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'INVALID_ID or another library error code',
  })
  async getShelves(
    @CurrentUser('id') accountId: string,
  ): Promise<LibraryShelvesResponse> {
    const result = await new GetLibraryShelves(
      this.shelvesPrisma,
      this.workSummaries,
    ).execute({
      accountId,
      year: new Date().getUTCFullYear(),
    });
    return unwrapLibraryResult(this.logger, result);
  }

  @Get('books')
  @ApiOperation({
    summary:
      'List the signed-in member books (filtered by shelf or by completion year) with pagination, shelf counts and read years',
  })
  @ApiOkResponse({ type: LibraryBooksResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'INVALID_ID, SHELF_INVALID, INVALID_PARTIAL_DATE, INVALID_POSITIVE_INTEGER',
  })
  async listBooks(
    @Query() params: ListLibraryBooksQueryParams,
    @CurrentUser('id') accountId: string,
  ): Promise<LibraryBooksResponse> {
    const parsed = parseBooksQuery(params);
    if (parsed.isFailure) {
      throw libraryExceptionOf(this.logger, parsed.errors ?? []);
    }
    const result = await new ListLibraryBooks(
      this.booksPrisma,
      this.workSummaries,
    ).execute({
      accountId,
      ...parsed.instance,
    });
    return unwrapLibraryResult(this.logger, result);
  }

  @Post('books')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Add a catalog work to the signed-in member library on a shelf or with an initial reading',
  })
  @ApiCreatedResponse({ type: LibraryChangeResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'INVALID_ID, ADD_CHOICE_INVALID, EDITION_NOT_OF_WORK, READING_START_REQUIRED, READING_DATE_PRECISION_INVALID, READING_DATE_IN_FUTURE, INVALID_PARTIAL_DATE',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'WORK_NOT_FOUND',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'BOOK_ALREADY_IN_LIBRARY (details: [{ bookId }])',
  })
  async addBook(
    @Body() body: AddBookBody,
    @CurrentUser('id') accountId: string,
  ): Promise<LibraryChangeResponse> {
    const result = await new AddBookToLibrary(
      this.libraryItems,
      this.workSummaries,
      this.workEditions,
      this.eventBus,
      () => new Date(),
    ).execute({
      accountId,
      workId: body?.workId,
      editionId: body?.editionId,
      choice: body?.choice,
      startedOn: body?.startedOn,
      finishedOn: body?.finishedOn,
      readMoreThanOnce: body?.readMoreThanOnce,
    });

    if (result.isFailure) {
      const errors = result.errors ?? [];
      if (errors.includes(LibraryErrors.BOOK_ALREADY_IN_LIBRARY)) {
        const rawWorkId = body?.workId;
        const normalized =
          typeof rawWorkId === 'string' && rawWorkId.trim() !== ''
            ? Id.tryCreate(rawWorkId)
            : null;
        const lookupWorkId =
          normalized?.isOk === true ? normalized.instance.value : rawWorkId;
        const owned = await this.ownedWorks.execute(accountId, [lookupWorkId]);
        if (owned.isFailure) {
          throw libraryExceptionOf(this.logger, owned.errors ?? []);
        }
        const existingBookId = owned.instance[0]?.bookId;
        throw libraryExceptionOf(
          this.logger,
          errors,
          existingBookId !== undefined
            ? [{ bookId: existingBookId }]
            : undefined,
        );
      }
      throw libraryExceptionOf(this.logger, errors);
    }

    return result.instance;
  }

  @Get('books/:bookId')
  @ApiOperation({
    summary:
      'Read a library book page with its work summary, ordered readings, selected reading, and quotes',
  })
  @ApiParam({ name: 'bookId', format: 'uuid' })
  @ApiOkResponse({ type: BookPageResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'INVALID_ID, READING_NUMBER_INVALID',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'BOOK_NOT_FOUND (also for a book belonging to another account), WORK_NOT_FOUND',
  })
  async getBookPage(
    @Param('bookId') bookId: string,
    @Query() params: BookPageQueryParams,
    @CurrentUser('id') accountId: string,
  ): Promise<BookPageResponse> {
    const readingNumber = parseReadingNumberQuery(params?.reading);
    if (readingNumber.isFailure) {
      throw libraryExceptionOf(this.logger, readingNumber.errors ?? []);
    }
    const result = await new GetBookPage(
      this.bookPagePrisma,
      this.workSummaries,
    ).execute({
      accountId,
      bookId,
      readingNumber: readingNumber.instance ?? undefined,
    });
    return unwrapLibraryResult(this.logger, result);
  }

  @Delete('books/:bookId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Remove a book and its readings and quotes from the signed-in member library',
  })
  @ApiParam({ name: 'bookId', format: 'uuid' })
  @ApiNoContentResponse({ description: 'Book removed, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'INVALID_ID',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'BOOK_NOT_FOUND (also for a book belonging to another account)',
  })
  async removeBook(
    @Param('bookId') bookId: string,
    @CurrentUser('id') accountId: string,
  ): Promise<void> {
    const result = await new RemoveBookFromLibrary(this.libraryItems).execute({
      accountId,
      bookId,
    });
    unwrapLibraryResult(this.logger, result);
  }

  @Put('books/:bookId/shelf')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Move a book in the signed-in member library to a shelf',
  })
  @ApiParam({ name: 'bookId', format: 'uuid' })
  @ApiOkResponse({ type: LibraryChangeResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'INVALID_ID, SHELF_INVALID',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'BOOK_NOT_FOUND (also for a book belonging to another account)',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'SHELF_WITH_OPEN_READING',
  })
  async moveToShelf(
    @Param('bookId') bookId: string,
    @Body() body: MoveBookToShelfBody,
    @CurrentUser('id') accountId: string,
  ): Promise<LibraryChangeResponse> {
    const result = await new MoveBookToShelf(
      this.libraryItems,
      () => new Date(),
    ).execute({
      accountId,
      bookId,
      shelf: body?.shelf,
    });
    return unwrapLibraryResult(this.logger, result);
  }

  @Post('books/:bookId/readings')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Start a reading, mark a book read, or record a past reading in the signed-in member library',
  })
  @ApiParam({ name: 'bookId', format: 'uuid' })
  @ApiCreatedResponse({ type: LibraryChangeResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'INVALID_ID, ADD_CHOICE_INVALID, EDITION_NOT_OF_WORK, READING_START_REQUIRED, READING_FINISH_DATE_REQUIRED, READING_DATES_OUT_OF_ORDER, READING_DATE_PRECISION_INVALID, READING_DATE_IN_FUTURE, INVALID_PARTIAL_DATE, READING_OVERLAP',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'BOOK_NOT_FOUND, WORK_NOT_FOUND',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'OPEN_READING_EXISTS',
  })
  async createReading(
    @Param('bookId') bookId: string,
    @Body() body: CreateReadingBody,
    @CurrentUser('id') accountId: string,
  ): Promise<LibraryChangeResponse> {
    if (body?.kind === 'start') {
      const result = await new StartReading(
        this.libraryItems,
        this.workEditions,
        () => new Date(),
      ).execute({
        accountId,
        bookId,
        startedOn: body.startedOn ?? '',
        editionId: body.editionId,
      });
      return unwrapLibraryResult(this.logger, result);
    }

    if (body?.kind === 'read') {
      const result = await new MarkBookRead(
        this.libraryItems,
        this.eventBus,
        () => new Date(),
      ).execute({
        accountId,
        bookId,
        finishedOn: body.finishedOn,
      });
      return unwrapLibraryResult(this.logger, result);
    }

    if (body?.kind === 'past') {
      const result = await new RecordPastReading(
        this.libraryItems,
        this.eventBus,
        () => new Date(),
      ).execute({
        accountId,
        bookId,
        startedOn: body.startedOn,
        finishedOn: body.finishedOn,
      });
      return unwrapLibraryResult(this.logger, result);
    }

    throw libraryExceptionOf(this.logger, [LibraryErrors.ADD_CHOICE_INVALID]);
  }

  @Post('books/:bookId/undo')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Undo a previous shelf move, reading creation, or status change on a library book',
  })
  @ApiParam({ name: 'bookId', format: 'uuid' })
  @ApiHeader({
    name: 'X-Time-Zone',
    required: false,
    description:
      'Client IANA time zone used to compute local_date (defaults to America/Sao_Paulo)',
  })
  @ApiOkResponse({ type: LibraryChangeResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'INVALID_ID, UNDO_INVALID, BOOK_EMPTY, READING_DATE_IN_FUTURE, READING_FINISH_DATE_REQUIRED, PROGRESS_PAGE_OVER_TOTAL',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'BOOK_NOT_FOUND, READING_NOT_FOUND',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'SHELF_WITH_OPEN_READING, READING_REOPEN_NOT_ALLOWED',
  })
  async undoChange(
    @Param('bookId') bookId: string,
    @Body() body: UndoLibraryChangeBody,
    @CurrentUser('id') accountId: string,
    @ClientTimeZone() timeZone?: string,
  ): Promise<LibraryChangeResponse> {
    const result = await new UndoLibraryChange(
      this.libraryItems,
      () => new Date(),
    ).execute({
      accountId,
      bookId,
      undo: body?.undo,
      timeZone,
    });
    return unwrapLibraryResult(this.logger, result);
  }

  @Get('works/ownership')
  @ApiOperation({
    summary:
      'Check which requested catalog works belong to the signed-in member library',
  })
  @ApiQuery({
    name: 'workIds',
    required: false,
    type: String,
    example:
      '5a1b7c10-0000-4000-8000-000000000001,5a1b7c10-0000-4000-8000-000000000002',
    description: `Comma-separated catalog work UUIDs (up to ${OWNERSHIP_MAX_WORK_IDS})`,
  })
  @ApiOkResponse({ type: [OwnedWorkResponse] })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'OWNERSHIP_TOO_MANY_WORKS, INVALID_ID',
  })
  async getWorksOwnership(
    @Query('workIds') workIds: string | string[] | undefined,
    @CurrentUser('id') accountId: string,
  ): Promise<OwnedWorkResponse[]> {
    const parsed = parseWorkIdsQuery(workIds);
    if (parsed.isFailure) {
      throw libraryExceptionOf(this.logger, parsed.errors ?? []);
    }
    if (parsed.instance.length === 0) {
      return [];
    }
    const result = await this.ownedWorks.execute(accountId, parsed.instance);
    return unwrapLibraryResult(this.logger, result);
  }

  @Get('works/:workId/shelf-status')
  @ApiOperation({
    summary:
      'Read the signed-in member shelf status of a catalog work and its most recent reading',
  })
  @ApiParam({ name: 'workId', format: 'uuid' })
  @ApiOkResponse({ type: ShelfStatusResponse })
  @ApiNoContentResponse({
    description: 'The work is not in the signed-in member library',
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'INVALID_ID',
  })
  async getShelfStatus(
    @Param('workId') workId: string,
    @CurrentUser('id') accountId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ShelfStatusResponse | undefined> {
    const result = await new GetShelfStatus(this.shelfStatusPrisma).execute({
      accountId,
      workId,
    });
    const status = unwrapLibraryResult(this.logger, result);
    if (status === null) {
      res.status(HttpStatus.NO_CONTENT);
      return undefined;
    }
    return status;
  }
}
