import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiInternalServerErrorResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  DeleteQuote,
  RestoreQuote,
  SaveQuote,
  UpdateQuote,
} from '@literaclubs/library';
import { CurrentUser } from '../../../shared/decorators';
import { ApiErrorResponse } from '../../../shared/errors';
import { InProcessEventBus } from '../../../shared/events';
import { LibraryItemPrisma } from '../provider/library-item.prisma';
import { QuotePrisma } from '../provider/quote.prisma';
import { unwrapLibraryResult } from './library-errors.http';
import { SaveQuoteBody, UpdateQuoteBody } from './library.request';
import { SavedQuoteResponse } from './library.response';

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
@Controller('library')
export class LibraryQuotesController {
  private readonly logger = new Logger(LibraryQuotesController.name);

  constructor(
    private readonly libraryItems: LibraryItemPrisma,
    private readonly quotes: QuotePrisma,
    private readonly eventBus: InProcessEventBus,
  ) {}

  @Post('books/:bookId/quotes')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Save a quote on a book (optionally linked to a reading) in the signed-in member library',
  })
  @ApiParam({ name: 'bookId', format: 'uuid' })
  @ApiCreatedResponse({ type: SavedQuoteResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'INVALID_ID, QUOTE_TEXT_REQUIRED, QUOTE_TEXT_TOO_LONG, QUOTE_PAGE_INVALID, QUOTE_PAGE_OVER_TOTAL, VISIBILITY_INVALID',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'BOOK_NOT_FOUND (also for a book belonging to another account), READING_NOT_FOUND',
  })
  async saveQuote(
    @Param('bookId') bookId: string,
    @Body() body: SaveQuoteBody,
    @CurrentUser('id') accountId: string,
  ): Promise<SavedQuoteResponse> {
    const result = await new SaveQuote(
      this.libraryItems,
      this.quotes,
      this.eventBus,
      () => new Date(),
    ).execute({
      accountId,
      bookId,
      readingId: body?.readingId,
      text: body?.text,
      page: body?.page,
      visibility: body?.visibility,
    });
    return unwrapLibraryResult(this.logger, result);
  }

  @Patch('quotes/:quoteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Edit the text, page, or visibility of a quote in the signed-in member library',
  })
  @ApiParam({ name: 'quoteId', format: 'uuid' })
  @ApiNoContentResponse({ description: 'Quote updated, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'INVALID_ID, QUOTE_TEXT_REQUIRED, QUOTE_TEXT_TOO_LONG, QUOTE_PAGE_INVALID, QUOTE_PAGE_OVER_TOTAL, VISIBILITY_INVALID',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'QUOTE_NOT_FOUND (also for a deleted quote or one belonging to another account), BOOK_NOT_FOUND',
  })
  async updateQuote(
    @Param('quoteId') quoteId: string,
    @Body() body: UpdateQuoteBody,
    @CurrentUser('id') accountId: string,
  ): Promise<void> {
    const result = await new UpdateQuote(
      this.quotes,
      this.libraryItems,
      this.eventBus,
      () => new Date(),
    ).execute({
      accountId,
      quoteId,
      text: body?.text,
      page: body?.page,
      visibility: body?.visibility,
    });
    unwrapLibraryResult(this.logger, result);
  }

  @Delete('quotes/:quoteId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Soft-delete a quote in the signed-in member library (idempotent when already deleted)',
  })
  @ApiParam({ name: 'quoteId', format: 'uuid' })
  @ApiNoContentResponse({ description: 'Quote deleted, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'INVALID_ID',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'QUOTE_NOT_FOUND (also for a quote belonging to another account)',
  })
  async deleteQuote(
    @Param('quoteId') quoteId: string,
    @CurrentUser('id') accountId: string,
  ): Promise<void> {
    const result = await new DeleteQuote(this.quotes, () => new Date()).execute(
      {
        accountId,
        quoteId,
      },
    );
    unwrapLibraryResult(this.logger, result);
  }

  @Post('quotes/:quoteId/restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Restore a soft-deleted quote in the signed-in member library (idempotent when already live)',
  })
  @ApiParam({ name: 'quoteId', format: 'uuid' })
  @ApiNoContentResponse({ description: 'Quote restored, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'INVALID_ID',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'QUOTE_NOT_FOUND (also for a quote belonging to another account)',
  })
  async restoreQuote(
    @Param('quoteId') quoteId: string,
    @CurrentUser('id') accountId: string,
  ): Promise<void> {
    const result = await new RestoreQuote(
      this.quotes,
      () => new Date(),
    ).execute({
      accountId,
      quoteId,
    });
    unwrapLibraryResult(this.logger, result);
  }
}
