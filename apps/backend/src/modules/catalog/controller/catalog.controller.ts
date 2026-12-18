import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import {
  AddManualBook,
  CatalogErrors,
  type ImportedBookDTO,
  ImportCandidate,
  ImportEditionByIsbn,
  isCatalogErrorCode,
  SearchCatalog,
  SearchGenres,
} from '@literaclubs/catalog';
import { Id, Result } from '@literaclubs/shared';
import { PrismaService } from '../../../db/prisma.service';
import { CurrentUser } from '../../../shared/decorators';
import { ApiErrorResponse, unexpectedError } from '../../../shared/errors';
import { resolveRequestLocale } from '../../../shared/http';
import { AuthorPrisma } from '../provider/author.prisma';
import { CachedBookMetadata } from '../provider/cached-book-metadata.provider';
import { CatalogSearchPrisma } from '../provider/catalog-search.prisma';
import { WorkEditionsPrisma } from '../provider/catalog-read.prisma';
import { EditionPrisma } from '../provider/edition.prisma';
import { SearchGenresPrisma } from '../provider/genre-read.prisma';
import { WorkPrisma } from '../provider/work.prisma';
import {
  AddManualBookBody,
  ImportCandidateBody,
  CatalogSearchQueryParams,
  GenreSearchQueryParams,
  ImportIsbnBody,
} from './catalog.request';
import {
  CatalogSearchResponse,
  EditionSummaryResponse,
  GenreResponse,
  ImportedBookResponse,
} from './catalog.response';

/** Codes from the shared value objects that the catalog entities pass through; they answer 400 like the catalog's own. */
const SHARED_CODES: readonly string[] = [
  'INVALID_PARTIAL_DATE',
  'INVALID_LANGUAGE_CODE',
  'INVALID_ID',
];

const STATUS_OF: Partial<Record<string, HttpStatus>> = {
  [CatalogErrors.ISBN_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [CatalogErrors.EXTERNAL_BOOK_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [CatalogErrors.EXTERNAL_BOOK_INCOMPLETE]: HttpStatus.UNPROCESSABLE_ENTITY,
  [CatalogErrors.WORK_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [CatalogErrors.WORK_ALREADY_EXISTS]: HttpStatus.CONFLICT,
  [CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]: HttpStatus.SERVICE_UNAVAILABLE,
};

const isKnownCode = (code: string): boolean =>
  isCatalogErrorCode(code) || SHARED_CODES.includes(code);

const ANY_OTHER_CODE = 'Any other catalog error code, such as INVALID_ISBN';

@ApiTags('catalog')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: ApiErrorResponse,
  description: 'Missing or invalid token',
})
@ApiInternalServerErrorResponse({
  type: ApiErrorResponse,
  description:
    'UNEXPECTED_ERROR: any failure that is no catalog error code (a database error, say), logged on the server',
})
@Controller('catalog')
export class CatalogController {
  private readonly logger = new Logger(CatalogController.name);

  constructor(
    private readonly workPrisma: WorkPrisma,
    private readonly editionPrisma: EditionPrisma,
    private readonly authorPrisma: AuthorPrisma,
    private readonly source: CachedBookMetadata,
    private readonly prisma: PrismaService,
    private readonly workEditions: WorkEditionsPrisma,
    private readonly ownSearch: CatalogSearchPrisma,
    private readonly genreSearch: SearchGenresPrisma,
  ) {}

  @Get('search')
  @ApiOperation({
    summary:
      'Search the catalog and the external source at once: up to 10 catalog rows first, then external rows, 20 in total',
  })
  @ApiOkResponse({
    type: CatalogSearchResponse,
    description:
      'Never a 503: when the external source fails the answer carries the catalog rows and externalUnavailable true',
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'SEARCH_QUERY_TOO_SHORT: fewer than 3 characters',
  })
  async search(
    @Query() params: CatalogSearchQueryParams,
  ): Promise<CatalogSearchResponse> {
    const result = await new SearchCatalog(this.ownSearch, this.source).execute(
      { query: typeof params?.q === 'string' ? params.q : '' },
    );
    if (result.isFailure) throw this.exceptionOf(result.errors ?? []);
    return result.instance;
  }

  @Get('genres')
  @ApiOperation({
    summary:
      'Search the genres a club can pick, named in the resolved request locale: names starting with the query first, then display order',
  })
  @ApiOkResponse({
    type: GenreResponse,
    isArray: true,
    description: 'An empty query lists the first genres in display order',
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'GENRE_SEARCH_LIMIT_INVALID: limit is not a whole number from 1 to 20; GENRE_SEARCH_QUERY_TOO_LONG: query over 80 characters',
  })
  async searchGenres(
    @Query() params: GenreSearchQueryParams,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<GenreResponse[]> {
    const limit = params?.limit;
    const result = await new SearchGenres(this.genreSearch).execute({
      query: typeof params?.query === 'string' ? params.query : undefined,
      limit: typeof limit === 'string' ? Number(limit) : undefined,
      locale: resolveRequestLocale(acceptLanguage),
    });
    if (result.isFailure) throw this.exceptionOf(result.errors ?? []);
    return result.instance;
  }

  @Post('imports/isbn')
  @ApiOperation({
    summary:
      'Bring a book into the catalog by its ISBN: the stored edition if there is one, else the one the sources know',
  })
  @ApiCreatedResponse({
    type: ImportedBookResponse,
    description: 'The edition was created',
  })
  @ApiOkResponse({
    type: ImportedBookResponse,
    description: 'The edition already existed (created is false)',
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: `INVALID_ISBN, ${ANY_OTHER_CODE}`,
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'ISBN_NOT_FOUND: no source knows the ISBN',
  })
  @ApiUnprocessableEntityResponse({
    type: ApiErrorResponse,
    description: 'EXTERNAL_BOOK_INCOMPLETE: the source has no title or author',
  })
  @ApiServiceUnavailableResponse({
    type: ApiErrorResponse,
    description: 'CATALOG_SOURCE_UNAVAILABLE: every source failed',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'WORK_ALREADY_EXISTS: a concurrent import took the work and the retry lost too; try again',
  })
  async importByIsbn(
    @Body() body: ImportIsbnBody,
    @CurrentUser('id') accountId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ImportedBookResponse> {
    const result = await new ImportEditionByIsbn(
      this.source,
      this.workPrisma,
      this.editionPrisma,
      this.authorPrisma,
      this.prisma,
    ).execute({ isbn: body?.isbn, accountId });
    return this.answer(result, res);
  }

  @Post('imports')
  @ApiOperation({
    summary:
      'Import a search result: the book is re-read from its source and grouped with what the catalog already holds',
  })
  @ApiCreatedResponse({
    type: ImportedBookResponse,
    description: 'The edition was created',
  })
  @ApiOkResponse({
    type: ImportedBookResponse,
    description: 'The edition already existed (created is false)',
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: `EXTERNAL_PROVIDER_INVALID, EXTERNAL_ID_INVALID, ${ANY_OTHER_CODE}`,
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'EXTERNAL_BOOK_NOT_FOUND: the source has no such book',
  })
  @ApiUnprocessableEntityResponse({
    type: ApiErrorResponse,
    description: 'EXTERNAL_BOOK_INCOMPLETE: the source has no title or author',
  })
  @ApiServiceUnavailableResponse({
    type: ApiErrorResponse,
    description: 'CATALOG_SOURCE_UNAVAILABLE: the source failed',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'WORK_ALREADY_EXISTS: a concurrent import took the work and the retry lost too; try again',
  })
  async importCandidate(
    @Body() body: ImportCandidateBody,
    @CurrentUser('id') accountId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ImportedBookResponse> {
    const result = await new ImportCandidate(
      this.source,
      this.workPrisma,
      this.editionPrisma,
      this.authorPrisma,
      this.prisma,
    ).execute({
      provider: body?.provider,
      externalId: body?.externalId,
      accountId,
    });
    return this.answer(result, res);
  }

  @Post('books')
  @ApiOperation({
    summary:
      'Register a book the sources do not have, as an unreviewed manual record',
  })
  @ApiCreatedResponse({
    type: ImportedBookResponse,
    description: 'The book was created',
  })
  @ApiOkResponse({
    type: ImportedBookResponse,
    description: 'An edition with this ISBN already existed (created is false)',
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: `WORK_TITLE_TOO_SHORT, WORK_AUTHOR_REQUIRED, INVALID_ISBN, ${ANY_OTHER_CODE}`,
  })
  async addManualBook(
    @Body() body: AddManualBookBody,
    @CurrentUser('id') accountId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ImportedBookResponse> {
    const result = await new AddManualBook(
      this.workPrisma,
      this.editionPrisma,
      this.authorPrisma,
      this.prisma,
    ).execute({
      title: body?.title,
      authors: body?.authors,
      pageCount: body?.pageCount,
      isbn: body?.isbn,
      accountId,
    });
    return this.answer(result, res);
  }

  @Get('works/:workId/editions')
  @ApiOperation({
    summary:
      'List the editions of a work: the default edition first, then by creation',
  })
  @ApiParam({ name: 'workId', format: 'uuid' })
  @ApiOkResponse({ type: EditionSummaryResponse, isArray: true })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'INVALID_ID: the work id is not a UUID',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'WORK_NOT_FOUND: the catalog has no such work',
  })
  async listEditions(
    @Param('workId') workId: string,
  ): Promise<EditionSummaryResponse[]> {
    const id = Id.tryCreate(workId);
    if (id.isFailure) throw this.exceptionOf(id.errors ?? []);
    const result = await this.workEditions.execute(id.instance.value);
    if (result.isFailure) throw this.exceptionOf(result.errors ?? []);
    if (result.instance === null) {
      throw this.exceptionOf([CatalogErrors.WORK_NOT_FOUND]);
    }
    return result.instance;
  }

  /** 201 when something was created, 200 when the edition already existed. */
  private answer(
    result: Result<ImportedBookDTO>,
    res: Response,
  ): ImportedBookResponse {
    if (result.isFailure) throw this.exceptionOf(result.errors ?? []);
    const { workId, editionId, created } = result.instance;
    res.status(created ? HttpStatus.CREATED : HttpStatus.OK);
    return { workId, editionId, created };
  }

  private exceptionOf(errors: string[]): HttpException {
    if (errors.length === 0 || !errors.every(isKnownCode)) {
      return unexpectedError(this.logger, 'Unexpected catalog failure', errors);
    }
    const status = errors
      .map((code) => STATUS_OF[code])
      .find((found) => found !== undefined);
    if (status === HttpStatus.NOT_FOUND)
      return new NotFoundException({ message: errors });
    if (status === HttpStatus.CONFLICT)
      return new ConflictException({ message: errors });
    if (status === HttpStatus.UNPROCESSABLE_ENTITY)
      return new UnprocessableEntityException({ message: errors });
    if (status === HttpStatus.SERVICE_UNAVAILABLE)
      return new ServiceUnavailableException({ message: errors });
    return new BadRequestException({ message: errors });
  }
}
