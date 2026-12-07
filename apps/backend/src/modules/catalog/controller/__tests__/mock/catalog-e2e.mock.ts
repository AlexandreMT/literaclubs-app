import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types';
import {
  type BookCandidate,
  type BookMetadataProvider,
  ExternalProvider,
  type ExternalRef,
  type Isbn,
} from '@literaclubs/catalog';
import { Result } from '@literaclubs/shared';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { ApiExceptionFilter } from '../../../../../shared/errors/api-exception.filter';
import { applyApiPrefix } from '../../../../../shared/http/api-prefix.config';
import { BrasilApiBookMetadata } from '../../../provider/brasil-api-book-metadata.provider';
import { OpenLibraryBookMetadata } from '../../../provider/open-library-book-metadata.provider';

/** A book source driven per test: what it knows is set by ISBN-13 or by external id; the rest is a miss. */
export class FakeBookSource implements BookMetadataProvider {
  private readonly byIsbn = new Map<string, Result<BookCandidate | null>>();
  private readonly bySearch = new Map<string, Result<BookCandidate[]>>();
  private readonly byExternalId = new Map<
    string,
    Result<BookCandidate | null>
  >();

  knowsIsbn(isbn13: string, candidate: BookCandidate): void {
    this.byIsbn.set(isbn13, Result.ok(candidate));
  }

  knowsExternalId(externalId: string, candidate: BookCandidate): void {
    this.byExternalId.set(externalId, Result.ok(candidate));
  }

  failsForIsbn(isbn13: string): void {
    this.byIsbn.set(isbn13, Result.fail('CATALOG_SOURCE_UNAVAILABLE'));
  }

  /** What `search` answers for a query (compared trimmed and lower-cased); any other query finds nothing. */
  knowsSearch(query: string, candidates: BookCandidate[]): void {
    this.bySearch.set(query.trim().toLowerCase(), Result.ok(candidates));
  }

  failsForSearch(query: string): void {
    this.bySearch.set(
      query.trim().toLowerCase(),
      Result.fail('CATALOG_SOURCE_UNAVAILABLE'),
    );
  }

  search(query: string): Promise<Result<BookCandidate[]>> {
    return Promise.resolve(
      this.bySearch.get(query.trim().toLowerCase()) ?? Result.ok([]),
    );
  }

  findByIsbn(isbn: Isbn): Promise<Result<BookCandidate | null>> {
    return Promise.resolve(this.byIsbn.get(isbn.isbn13) ?? Result.ok(null));
  }

  findByExternalId(ref: ExternalRef): Promise<Result<BookCandidate | null>> {
    return Promise.resolve(
      this.byExternalId.get(ref.externalId) ?? Result.ok(null),
    );
  }
}

export type CatalogE2eApp = {
  app: INestApplication<App>;
  openLibrary: FakeBookSource;
  brasilApi: FakeBookSource;
};

/** The app as main.ts builds it, with both book sources replaced by fakes so no test reaches the network. */
export async function createCatalogE2eApp(): Promise<CatalogE2eApp> {
  const openLibrary = new FakeBookSource();
  const brasilApi = new FakeBookSource();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(OpenLibraryBookMetadata)
    .useValue(openLibrary)
    .overrideProvider(BrasilApiBookMetadata)
    .useValue(brasilApi)
    .compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.useGlobalFilters(new ApiExceptionFilter());
  applyApiPrefix(app);
  await app.init();
  return { app, openLibrary, brasilApi };
}

/** A valid ISBN-13 with random digits (prefix 979, so no source treats it as Brazilian, or 97885 when `brazilian`). */
export function randomIsbn13(brazilian = false): string {
  const body = brazilian
    ? `97885${Math.floor(Math.random() * 1e7)
        .toString()
        .padStart(7, '0')}`
    : `979${Math.floor(Math.random() * 1e9)
        .toString()
        .padStart(9, '0')}`;
  const sum = body
    .split('')
    .reduce(
      (total, digit, index) =>
        total + Number(digit) * (index % 2 === 0 ? 1 : 3),
      0,
    );
  return `${body}${(10 - (sum % 10)) % 10}`;
}

export function openLibraryCandidate(
  editionId: string,
  workId: string,
  overrides: { isbn13?: string; title?: string } = {},
): BookCandidate {
  const title = overrides.title ?? `Livro de teste ${workId}`;
  return {
    source: { provider: ExternalProvider.OPEN_LIBRARY, externalId: editionId },
    work: { title, authors: ['Autora Teste'], externalWorkId: workId },
    edition: { title, isbn13: overrides.isbn13 },
  };
}

/** Deletes only what a suite created: the works (their editions, links and refs go with them) and their orphaned authors. */
export async function cleanupCatalog(
  prisma: PrismaService,
  workIds: string[],
): Promise<void> {
  const links = await prisma.client.workAuthor.findMany({
    where: { workId: { in: workIds } },
    select: { authorId: true },
  });
  await prisma.client.work.deleteMany({ where: { id: { in: workIds } } });
  await prisma.client.author.deleteMany({
    where: {
      id: { in: links.map((link) => link.authorId) },
      works: { none: {} },
    },
  });
}
