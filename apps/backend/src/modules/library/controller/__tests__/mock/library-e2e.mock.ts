import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { ApiExceptionFilter } from '../../../../../shared/errors/api-exception.filter';
import { applyApiPrefix } from '../../../../../shared/http/api-prefix.config';
import { cleanupAccess } from '../../../../access/controller/__tests__/mock/access-e2e.mock';
import {
  cleanupCatalog,
  FakeBookSource,
} from '../../../../catalog/controller/__tests__/mock/catalog-e2e.mock';
import { BrasilApiBookMetadata } from '../../../../catalog/provider/brasil-api-book-metadata.provider';
import { OpenLibraryBookMetadata } from '../../../../catalog/provider/open-library-book-metadata.provider';

export type SeededWork = {
  workId: string;
  defaultEditionId: string;
  secondEditionId: string;
  title: string;
  authors: string[];
};

export type SeedWorkOptions = {
  title?: string;
  authors?: string[];
  defaultPageCount?: number;
  secondPageCount?: number;
  coverUrl?: string;
};

/** The app as main.ts builds it, with catalog external providers replaced by fakes so no test reaches the network. */
export async function createLibraryE2eApp(): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(OpenLibraryBookMetadata)
    .useValue(new FakeBookSource())
    .overrideProvider(BrasilApiBookMetadata)
    .useValue(new FakeBookSource())
    .compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.useGlobalFilters(new ApiExceptionFilter());
  applyApiPrefix(app);
  await app.init();
  return app;
}

/** Registers a manual work with two editions through POST /catalog/books and returns its work and edition ids. */
export async function seedWork(
  app: INestApplication<App>,
  token: string,
  options: SeedWorkOptions = {},
): Promise<SeededWork> {
  const title = options.title ?? `Livro Biblioteca ${randomUUID()}`;
  const authors = options.authors ?? ['Autora Teste'];
  const defaultPageCount = options.defaultPageCount ?? 240;
  const secondPageCount = options.secondPageCount ?? 312;

  const created = await request(app.getHttpServer())
    .post('/api/v1/catalog/books')
    .set('Authorization', `Bearer ${token}`)
    .send({ title, authors, pageCount: defaultPageCount })
    .expect(201);

  const workId = String(created.body.workId);
  const defaultEditionId = String(created.body.editionId);
  const prisma = app.get(PrismaService);
  const work = await prisma.client.work.findUniqueOrThrow({
    where: { id: workId },
    select: { createdBy: true },
  });

  if (options.coverUrl !== undefined) {
    await prisma.client.edition.update({
      where: { id: defaultEditionId },
      data: { coverUrl: options.coverUrl },
    });
  }

  const secondEditionId = randomUUID();
  await prisma.client.edition.create({
    data: {
      id: secondEditionId,
      workId,
      title: `${title} (2a ed.)`,
      pageCount: secondPageCount,
      format: 'physical',
      reviewStatus: 'unreviewed',
      sourceProvider: 'manual',
      createdBy: work.createdBy,
    },
  });

  return { workId, defaultEditionId, secondEditionId, title, authors };
}

/** Deletes all library items, catalog works created by these accounts (plus any explicit workIds), and the accounts. */
export async function cleanupLibrary(
  prisma: PrismaService,
  accountIds: string[],
  workIds: string[] = [],
): Promise<void> {
  if (accountIds.length > 0) {
    await prisma.client.libraryItem.deleteMany({
      where: { accountId: { in: accountIds } },
    });
  }

  const createdWorks =
    accountIds.length > 0
      ? await prisma.client.work.findMany({
          where: { createdBy: { in: accountIds } },
          select: { id: true },
        })
      : [];
  const targetWorkIds = [
    ...new Set([...workIds, ...createdWorks.map((work) => work.id)]),
  ];
  if (targetWorkIds.length > 0) {
    await cleanupCatalog(prisma, targetWorkIds);
  }

  if (accountIds.length > 0) {
    await cleanupAccess(prisma, { accountIds });
  }
}
