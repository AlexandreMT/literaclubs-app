import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  Patch,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiHeader,
  ApiInternalServerErrorResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  ChangeReadingStatus,
  DeleteReading,
  RateReading,
  UpdateReading,
  UpdateReadingNotes,
  UpdateReadingProgress,
} from '@literaclubs/library';
import { ClientTimeZone, CurrentUser } from '../../../shared/decorators';
import { ApiErrorResponse } from '../../../shared/errors';
import { InProcessEventBus } from '../../../shared/events';
import { WorkEditionsPrisma } from '../../catalog';
import { LibraryItemPrisma } from '../provider/library-item.prisma';
import { unwrapLibraryResult } from './library-errors.http';
import {
  ChangeReadingStatusBody,
  RateReadingBody,
  UpdateReadingBody,
  UpdateReadingNotesBody,
  UpdateReadingProgressBody,
} from './library.request';
import { LibraryChangeResponse } from './library.response';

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
@Controller('library/readings')
export class LibraryReadingsController {
  private readonly logger = new Logger(LibraryReadingsController.name);

  constructor(
    private readonly libraryItems: LibraryItemPrisma,
    private readonly workEditions: WorkEditionsPrisma,
    private readonly eventBus: InProcessEventBus,
  ) {}

  @Put(':readingId/status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Change the status of a reading in the signed-in member library',
  })
  @ApiParam({ name: 'readingId', format: 'uuid' })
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
      'INVALID_ID, READING_STATUS_INVALID, READING_FINISH_DATE_REQUIRED, READING_DATE_PRECISION_INVALID, READING_DATE_IN_FUTURE, INVALID_PARTIAL_DATE',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'READING_NOT_FOUND (also for a reading belonging to another account)',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'READING_REOPEN_NOT_ALLOWED, SHELF_WITH_OPEN_READING',
  })
  async changeStatus(
    @Param('readingId') readingId: string,
    @Body() body: ChangeReadingStatusBody,
    @CurrentUser('id') accountId: string,
    @ClientTimeZone() timeZone?: string,
  ): Promise<LibraryChangeResponse> {
    const result = await new ChangeReadingStatus(
      this.libraryItems,
      this.eventBus,
      () => new Date(),
    ).execute({
      accountId,
      readingId,
      status: body?.status,
      finishedOn: body?.finishedOn,
      timeZone,
    });
    return unwrapLibraryResult(this.logger, result);
  }

  @Put(':readingId/progress')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Update the progress of a reading in the signed-in member library',
  })
  @ApiParam({ name: 'readingId', format: 'uuid' })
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
      'INVALID_ID, PROGRESS_INVALID, PROGRESS_PAGE_NEEDS_TOTAL, PROGRESS_PAGE_OVER_TOTAL',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'READING_NOT_FOUND (also for a reading belonging to another account)',
  })
  async updateProgress(
    @Param('readingId') readingId: string,
    @Body() body: UpdateReadingProgressBody,
    @CurrentUser('id') accountId: string,
    @ClientTimeZone() timeZone?: string,
  ): Promise<LibraryChangeResponse> {
    const result = await new UpdateReadingProgress(
      this.libraryItems,
      () => new Date(),
    ).execute({
      accountId,
      readingId,
      progress: {
        kind: body?.kind,
        value: body?.value,
      },
      timeZone,
    });
    return unwrapLibraryResult(this.logger, result);
  }

  @Patch(':readingId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Edit details of a reading (edition, total pages, dates, progress) in the signed-in member library',
  })
  @ApiParam({ name: 'readingId', format: 'uuid' })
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
      'INVALID_ID, EDITION_NOT_OF_WORK, TOTAL_PAGES_INVALID, PROGRESS_INVALID, PROGRESS_PAGE_NEEDS_TOTAL, PROGRESS_PAGE_OVER_TOTAL, READING_DATE_PRECISION_INVALID, READING_DATE_IN_FUTURE, READING_DATES_OUT_OF_ORDER, READING_START_REQUIRED, READING_FINISH_DATE_REQUIRED, READING_OVERLAP, INVALID_PARTIAL_DATE',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'READING_NOT_FOUND (also for a reading belonging to another account), WORK_NOT_FOUND',
  })
  async updateReading(
    @Param('readingId') readingId: string,
    @Body() body: UpdateReadingBody,
    @CurrentUser('id') accountId: string,
    @ClientTimeZone() timeZone?: string,
  ): Promise<LibraryChangeResponse> {
    const result = await new UpdateReading(
      this.libraryItems,
      this.workEditions,
      () => new Date(),
    ).execute({
      accountId,
      readingId,
      editionId: body?.editionId,
      totalPages: body?.totalPages,
      startedOn: body?.startedOn,
      finishedOn: body?.finishedOn,
      progress: body?.progress,
      timeZone,
    });
    return unwrapLibraryResult(this.logger, result);
  }

  @Put(':readingId/notes')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Update or clear personal notes on a reading in the signed-in member library',
  })
  @ApiParam({ name: 'readingId', format: 'uuid' })
  @ApiNoContentResponse({ description: 'Notes updated, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'INVALID_ID, NOTES_TOO_LONG',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'READING_NOT_FOUND (also for a reading belonging to another account)',
  })
  async updateNotes(
    @Param('readingId') readingId: string,
    @Body() body: UpdateReadingNotesBody,
    @CurrentUser('id') accountId: string,
  ): Promise<void> {
    const result = await new UpdateReadingNotes(
      this.libraryItems,
      () => new Date(),
    ).execute({
      accountId,
      readingId,
      notes: body?.notes ?? null,
    });
    unwrapLibraryResult(this.logger, result);
  }

  @Put(':readingId/rating')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Set or clear the rating and rating visibility of a reading in the signed-in member library',
  })
  @ApiParam({ name: 'readingId', format: 'uuid' })
  @ApiNoContentResponse({ description: 'Rating updated, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'INVALID_ID, RATING_INVALID, VISIBILITY_INVALID',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'READING_NOT_FOUND (also for a reading belonging to another account)',
  })
  async rateReading(
    @Param('readingId') readingId: string,
    @Body() body: RateReadingBody,
    @CurrentUser('id') accountId: string,
  ): Promise<void> {
    const result = await new RateReading(
      this.libraryItems,
      this.eventBus,
      () => new Date(),
    ).execute({
      accountId,
      readingId,
      rating: body?.rating,
      visibility: body?.visibility,
    });
    unwrapLibraryResult(this.logger, result);
  }

  @Delete(':readingId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Delete a reading from the signed-in member library (moving the book to to_read if it was the only reading)',
  })
  @ApiParam({ name: 'readingId', format: 'uuid' })
  @ApiOkResponse({ type: LibraryChangeResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'INVALID_ID',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'READING_NOT_FOUND (also for a reading belonging to another account)',
  })
  async deleteReading(
    @Param('readingId') readingId: string,
    @CurrentUser('id') accountId: string,
  ): Promise<LibraryChangeResponse> {
    const result = await new DeleteReading(
      this.libraryItems,
      () => new Date(),
    ).execute({
      accountId,
      readingId,
    });
    return unwrapLibraryResult(this.logger, result);
  }
}
