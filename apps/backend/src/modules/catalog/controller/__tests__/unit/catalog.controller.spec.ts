import {
  BadRequestException,
  ConflictException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Response } from 'express';
import { CatalogErrors, isCatalogErrorCode } from '@literaclubs/catalog';
import { Result } from '@literaclubs/shared';
import { PrismaService } from '../../../../../db/prisma.service';
import { WorkEditionsPrisma } from '../../../provider/catalog-read.prisma';
import { AuthorPrisma } from '../../../provider/author.prisma';
import { CachedBookMetadata } from '../../../provider/cached-book-metadata.provider';
import { CatalogSearchPrisma } from '../../../provider/catalog-search.prisma';
import { EditionPrisma } from '../../../provider/edition.prisma';
import { SearchGenresPrisma } from '../../../provider/genre-read.prisma';
import { WorkPrisma } from '../../../provider/work.prisma';
import { CatalogController } from '../../catalog.controller';
import { ImportIsbnBody } from '../../catalog.request';

const ACCOUNT = '00000000-0000-4000-8000-000000000001';
const BODY: ImportIsbnBody = { isbn: '9788535902778' };
const RAW_PRISMA_TEXT =
  '\nInvalid `prisma.edition.findUnique()` invocation: connection refused';

/** A controller whose edition lookup fails with `errors`, so the use case answers them. */
const failingWith = (
  errors: string[],
  genreSearch?: Partial<SearchGenresPrisma>,
) =>
  new CatalogController(
    {} as WorkPrisma,
    {
      findByIsbn13: jest
        .fn<Promise<Result<never>>, [string]>()
        .mockResolvedValue(Result.fail(errors)),
    } as unknown as EditionPrisma,
    {} as AuthorPrisma,
    {} as CachedBookMetadata,
    {} as PrismaService,
    {} as WorkEditionsPrisma,
    {} as CatalogSearchPrisma,
    (genreSearch ?? {}) as SearchGenresPrisma,
  );

const response = () => {
  const status = jest.fn();
  return { status, res: { status } as unknown as Response };
};

describe('CatalogController', () => {
  let logError: jest.SpyInstance;

  beforeEach(() => {
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  test.each([
    [CatalogErrors.ISBN_NOT_FOUND, NotFoundException],
    [CatalogErrors.EXTERNAL_BOOK_NOT_FOUND, NotFoundException],
    [CatalogErrors.EXTERNAL_BOOK_INCOMPLETE, UnprocessableEntityException],
    [CatalogErrors.CATALOG_SOURCE_UNAVAILABLE, ServiceUnavailableException],
    [CatalogErrors.WORK_ALREADY_EXISTS, ConflictException],
    [CatalogErrors.INVALID_ISBN, BadRequestException],
    [CatalogErrors.WORK_AUTHOR_REQUIRED, BadRequestException],
    ['INVALID_PARTIAL_DATE', BadRequestException],
    ['INVALID_LANGUAGE_CODE', BadRequestException],
    ['INVALID_ID', BadRequestException],
  ])('the code %s answers its status with the code', async (code, status) => {
    const attempt = failingWith([code]).importByIsbn(
      BODY,
      ACCOUNT,
      response().res,
    );

    await expect(attempt).rejects.toBeInstanceOf(status);
    await expect(attempt).rejects.toMatchObject({
      response: { message: [code] },
    });
    expect(logError).not.toHaveBeenCalled();
  });

  test('every catalog code has a status (400 unless mapped)', async () => {
    for (const code of Object.values(CatalogErrors)) {
      expect(isCatalogErrorCode(code)).toBe(true);
      await expect(
        failingWith([code]).importByIsbn(BODY, ACCOUNT, response().res),
      ).rejects.not.toBeInstanceOf(InternalServerErrorException);
    }
  });

  test('a failure that is no catalog code answers a logged 500 with UNEXPECTED_ERROR, never 400 or the raw text', async () => {
    const attempt = failingWith([RAW_PRISMA_TEXT]).importByIsbn(
      BODY,
      ACCOUNT,
      response().res,
    );

    await expect(attempt).rejects.toBeInstanceOf(InternalServerErrorException);
    await expect(attempt).rejects.toMatchObject({
      response: { message: ['UNEXPECTED_ERROR'] },
    });
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
  });

  test('a raw text mixed with a catalog code is still unexpected', async () => {
    await expect(
      failingWith([CatalogErrors.INVALID_ISBN, RAW_PRISMA_TEXT]).importByIsbn(
        BODY,
        ACCOUNT,
        response().res,
      ),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
  });

  test('searchGenres forwards resolved Accept-Language to SearchGenres', async () => {
    const execute = jest
      .fn()
      .mockResolvedValue(
        Result.ok([{ id: '1', key: 'fantasy', name: 'Fantasy' }]),
      );
    const controller = failingWith([], { execute });

    await controller.searchGenres(
      { query: 'fan', limit: '5' },
      'es-ES,en;q=0.8',
    );
    expect(execute).toHaveBeenCalledWith({
      query: 'fan',
      limit: 5,
      locale: 'es',
    });

    await controller.searchGenres({}, 'fr-FR');
    expect(execute).toHaveBeenLastCalledWith({
      query: '',
      limit: 10,
      locale: 'en',
    });
  });
});
