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
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiExtraModels,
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
  GetLibraryShelves,
  LibraryErrors,
  OWNERSHIP_MAX_WORK_IDS,
  RemoveBookFromLibrary,
} from '@literaclubs/library';
import { Id, Result } from '@literaclubs/shared';
import { CurrentUser } from '../../../shared/decorators';
import { ApiErrorResponse } from '../../../shared/errors';
import { InProcessEventBus } from '../../../shared/events';
import { WorkEditionsPrisma, WorkSummariesPrisma } from '../../catalog';
import { LibraryItemPrisma } from '../provider/library-item.prisma';
import {
  LibraryShelvesPrisma,
  OwnedWorksPrisma,
} from '../provider/library-read.prisma';
import { libraryExceptionOf } from './library-errors.http';
import { AddBookBody } from './library.request';
import {
  LibraryChangeResponse,
  LibraryShelvesResponse,
  OwnedWorkResponse,
  RemoveReadingUndoResponse,
  RestoreReadingUndoResponse,
  RestoreShelfUndoResponse,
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
    private readonly ownedWorks: OwnedWorksPrisma,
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
    if (result.isFailure) {
      throw libraryExceptionOf(this.logger, result.errors ?? []);
    }
    return result.instance;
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
    if (result.isFailure) {
      throw libraryExceptionOf(this.logger, result.errors ?? []);
    }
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
    if (result.isFailure) {
      throw libraryExceptionOf(this.logger, result.errors ?? []);
    }
    return result.instance;
  }
}
