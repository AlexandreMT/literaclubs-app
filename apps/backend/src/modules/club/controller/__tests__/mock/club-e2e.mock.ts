import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import {
  CatalogTextNormalizer,
  GENRE_DEFAULT_LOCALE,
} from '@literaclubs/catalog';
import {
  ClubStatus,
  ClubStep,
  ClubVisibility,
  MeetingCadence,
  Membership,
  MembershipStatus,
} from '@literaclubs/club';
import {
  type ClubPermission,
  type ClubRole,
  DateOnly,
  TimeZone,
} from '@literaclubs/shared';
import { AppModule } from '../../../../../app.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { ApiExceptionFilter } from '../../../../../shared/errors/api-exception.filter';
import { applyApiPrefix } from '../../../../../shared/http/api-prefix.config';
import {
  cleanupAccess,
  createTestAccount,
  type TestAccount,
} from '../../../../access/controller/__tests__/mock/access-e2e.mock';
import { cleanupCatalog } from '../../../../catalog/controller/__tests__/mock/catalog-e2e.mock';
import { S3FileStorage, S3PrivateFileStorage } from '../../../../media';
import { InMemoryFileStorage } from '../../../../media/provider/__tests__/mock/in-memory-file-storage';
import { InMemoryPrivateFileStorage } from '../../../../media/provider/__tests__/mock/in-memory-private-file-storage';
import { makeClub } from '../../../provider/__tests__/e2e/club-fixtures';
import { ClubPrisma } from '../../../provider/club.prisma';
import { MembershipPrisma } from '../../../provider/membership.prisma';

/** The zone of every seeded club. */
export const SEEDED_CLUB_TIME_ZONE = 'America/Sao_Paulo';

/** The app as main.ts builds it, with both file storages kept in memory so no test reaches MinIO. */
export async function createClubE2eApp(
  storage: InMemoryFileStorage,
  privateStorage: InMemoryPrivateFileStorage = new InMemoryPrivateFileStorage(),
): Promise<INestApplication<App>> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(S3FileStorage)
    .useValue(storage)
    .overrideProvider(S3PrivateFileStorage)
    .useValue(privateStorage)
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

/** Deletes the clubs with their readings, memberships and media of these accounts, the genres, and the accounts. */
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
  await prisma.client.clubReading.deleteMany({
    where: { clubId: { in: clubIds } },
  });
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

export type SeededClub = { id: string; slug: string };

/** A published club in São Paulo time, created by `creatorId`, who is not yet a member (see `seedMembership`). */
export async function seedPublishedClub(
  app: INestApplication<App>,
  creatorId: string,
  visibility: ClubVisibility,
): Promise<SeededClub> {
  const now = new Date();
  const club = makeClub({
    slug: `leituras-${uniqueWord()}`,
    name: 'Clube de Leituras',
    description: 'Um clube para ler juntos.',
    meetingCadence: MeetingCadence.WEEKLY,
    timeZone: SEEDED_CLUB_TIME_ZONE,
    visibility,
    status: ClubStatus.PUBLISHED,
    furthestStep: ClubStep.REVIEW,
    creatorId,
    publishedAt: now,
    createdAt: now,
    updatedAt: now,
  });
  const created = await app.get(ClubPrisma).create(club);
  if (created.isFailure) throw new Error(created.errors!.join(', '));
  return { id: club.id, slug: club.props.slug! };
}

/** An active membership with this role; `permissions` are the grants of a moderator. */
export async function seedMembership(
  app: INestApplication<App>,
  input: {
    clubId: string;
    accountId: string;
    role: ClubRole;
    permissions?: ClubPermission[];
  },
): Promise<void> {
  const now = new Date();
  const membership = Membership.create({
    id: randomUUID(),
    clubId: input.clubId,
    accountId: input.accountId,
    role: input.role,
    status: MembershipStatus.Active,
    permissions: input.permissions ?? [],
    periods: [
      { id: randomUUID(), joinedAt: now, leftAt: null, exitReason: null },
    ],
    createdAt: now,
    updatedAt: now,
  });
  const created = await app.get(MembershipPrisma).create(membership);
  if (created.isFailure) throw new Error(created.errors!.join(', '));
}

/** A manual catalog work whose default (and only) edition has `pageCount` pages; delete it with `cleanupCatalog`. */
export async function seedReadingWork(
  prisma: PrismaService,
  title: string,
  pageCount = 368,
): Promise<{ workId: string; editionId: string }> {
  const workId = randomUUID();
  const editionId = randomUUID();
  await prisma.client.work.create({
    data: {
      id: workId,
      title,
      normalizedTitle: CatalogTextNormalizer.title(title),
      reviewStatus: 'unreviewed',
      sourceProvider: 'manual',
    },
  });
  await prisma.client.edition.create({
    data: {
      id: editionId,
      workId,
      title,
      pageCount,
      format: 'physical',
      reviewStatus: 'unreviewed',
      sourceProvider: 'manual',
    },
  });
  await prisma.client.work.update({
    where: { id: workId },
    data: { defaultEditionId: editionId },
  });
  return { workId, editionId };
}

/** The club-zone day `offset` days from today (`YYYY-MM-DD`), so schedules follow the real clock. */
export function clubDay(offset: number): string {
  const today = TimeZone.create(SEEDED_CLUB_TIME_ZONE).localDateOf(new Date());
  return DateOnly.create(today).addDays(offset).value;
}

/** The people and clubs of the club reading suites: the owner runs both clubs, the member belongs to both. */
export type ClubReadingCast = {
  owner: TestAccount;
  moderator: TestAccount;
  moderatorWithoutGrant: TestAccount;
  member: TestAccount;
  outsider: TestAccount;
  publicClub: SeededClub;
  privateClub: SeededClub;
  work: { workId: string; editionId: string; title: string };
};

export async function seedClubReadingCast(
  app: INestApplication<App>,
  label: string,
): Promise<ClubReadingCast> {
  const account = (role: string) =>
    createTestAccount(app, `${label}-${role}-${randomUUID()}`);
  const owner = await account('owner');
  const moderator = await account('moderator');
  const moderatorWithoutGrant = await account('moderator-no-grant');
  const member = await account('member');
  const outsider = await account('outsider');

  const publicClub = await seedPublishedClub(
    app,
    owner.id,
    ClubVisibility.PUBLIC,
  );
  const privateClub = await seedPublishedClub(
    app,
    owner.id,
    ClubVisibility.PRIVATE,
  );
  for (const club of [publicClub, privateClub]) {
    await seedMembership(app, {
      clubId: club.id,
      accountId: owner.id,
      role: 'owner',
    });
    await seedMembership(app, {
      clubId: club.id,
      accountId: member.id,
      role: 'member',
    });
  }
  await seedMembership(app, {
    clubId: publicClub.id,
    accountId: moderator.id,
    role: 'moderator',
    permissions: ['club.readings.manage'],
  });
  await seedMembership(app, {
    clubId: publicClub.id,
    accountId: moderatorWithoutGrant.id,
    role: 'moderator',
    permissions: ['club.members.approve'],
  });

  const title = `Dom Casmurro ${uniqueWord()}`;
  const work = await seedReadingWork(app.get(PrismaService), title);
  return {
    owner,
    moderator,
    moderatorWithoutGrant,
    member,
    outsider,
    publicClub,
    privateClub,
    work: { ...work, title },
  };
}

export async function cleanupClubReadingCast(
  prisma: PrismaService,
  cast: ClubReadingCast,
): Promise<void> {
  await cleanupClub(prisma, [
    cast.owner.id,
    cast.moderator.id,
    cast.moderatorWithoutGrant.id,
    cast.member.id,
    cast.outsider.id,
  ]);
  await cleanupCatalog(prisma, [cast.work.workId]);
}

/** A stage as the API takes it: pages and a discussion at 20:00 on the club-zone day `discussionDate`. */
export function stageFields(
  pageFrom: number,
  pageTo: number,
  discussionDate: string,
): Record<string, unknown> {
  return { pageFrom, pageTo, discussionDate, discussionTime: '20:00' };
}

/** The reading's version as the page loads it: the `updatedAt` an edit sends back as `expectedUpdatedAt`. */
export async function readingVersion(
  app: INestApplication<App>,
  reading: string,
  account: TestAccount,
): Promise<string> {
  const view = await request(app.getHttpServer())
    .get(reading)
    .set({ Authorization: `Bearer ${account.token}` })
    .expect(200);
  return String(view.body.updatedAt);
}

/** The leading bytes of a PDF, enough for the document type check. */
export const PDF_BYTES = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n',
);
