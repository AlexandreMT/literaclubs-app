import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { App } from 'supertest/types';
import {
  CatalogTextNormalizer,
  GENRE_DEFAULT_LOCALE,
} from '@literaclubs/catalog';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { ApiExceptionFilter } from '../../../../../shared/errors/api-exception.filter';
import { applyApiPrefix } from '../../../../../shared/http/api-prefix.config';
import { cleanupAccess } from '../../../../access/controller/__tests__/mock/access-e2e.mock';
import { S3FileStorage } from '../../../../media';
import { InMemoryFileStorage } from '../../../../media/provider/__tests__/mock/in-memory-file-storage';

/** The app as main.ts builds it, with the file storage kept in memory so no test reaches MinIO. */
export async function createClubE2eApp(
  storage: InMemoryFileStorage,
): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(S3FileStorage)
    .useValue(storage)
    .compile();
  const app = moduleRef.createNestApplication<INestApplication<App>>();
  app.useGlobalFilters(new ApiExceptionFilter());
  applyApiPrefix(app);
  await app.init();
  return app;
}

/** An active genre named `name` in the default locale; returns its id. */
export async function seedGenre(
  prisma: PrismaService,
  name: string,
): Promise<string> {
  const id = randomUUID();
  await prisma.client.genre.create({
    data: {
      id,
      key: `e2e-club-${id}`,
      active: true,
      sortOrder: 1000,
      translations: {
        create: {
          locale: GENRE_DEFAULT_LOCALE,
          name,
          normalizedName: CatalogTextNormalizer.title(name),
        },
      },
    },
  });
  return id;
}

/** Deletes the clubs, memberships and media of these accounts, the genres, and the accounts. */
export async function cleanupClub(
  prisma: PrismaService,
  accountIds: string[],
  genreIds: string[] = [],
): Promise<void> {
  const clubs = await prisma.client.club.findMany({
    where: { creatorId: { in: accountIds } },
    select: { id: true },
  });
  const clubIds = clubs.map((club) => club.id);
  await prisma.client.membership.deleteMany({
    where: {
      OR: [{ clubId: { in: clubIds } }, { accountId: { in: accountIds } }],
    },
  });
  await prisma.client.club.deleteMany({ where: { id: { in: clubIds } } });
  await prisma.client.mediaAsset.deleteMany({
    where: { ownerId: { in: accountIds } },
  });
  await prisma.client.genre.deleteMany({ where: { id: { in: genreIds } } });
  await cleanupAccess(prisma, { accountIds });
}

/** A lowercase random word, so names and addresses never collide with other runs. */
export function uniqueWord(): string {
  return randomUUID().replace(/-/g, '').slice(0, 10);
}
