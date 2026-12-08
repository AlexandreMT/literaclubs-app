import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ChangeReadingStatus } from '@literaclubs/library';
import { CurrentUser } from '../../../shared/decorators';
import { ApiErrorResponse } from '../../../shared/errors';
import { InProcessEventBus } from '../../../shared/events';
import { LibraryItemPrisma } from '../provider/library-item.prisma';
import { unwrapLibraryResult } from './library-errors.http';
import { ChangeReadingStatusBody } from './library.request';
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
    private readonly eventBus: InProcessEventBus,
  ) {}

  @Put(':readingId/status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Change the status of a reading in the signed-in member library',
  })
  @ApiParam({ name: 'readingId', format: 'uuid' })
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
    });
    return unwrapLibraryResult(this.logger, result);
  }
}
