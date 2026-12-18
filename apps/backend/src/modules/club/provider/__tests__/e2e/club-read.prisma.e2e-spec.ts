import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { Club } from '@literaclubs/club';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { ClubPrisma } from '../../club.prisma';
import { ClubBySlugPrisma, OpenClubDraftPrisma } from '../../club-read.prisma';
import { makeClub } from './club-fixtures';

// Needs Postgres with the migrations applied. Every record gets random UUIDs and the suite deletes only the ids it created.
describe('Club read adapters (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let clubs: ClubPrisma;
  let bySlug: ClubBySlugPrisma;
  let openDraft: OpenClubDraftPrisma;
  const clubIds: string[] = [];

  const store = async (club: Club): Promise<Club> => {
    clubIds.push(club.id);
    expect((await clubs.create(club)).isOk).toBe(true);
    return club;
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [ClubPrisma, ClubBySlugPrisma, OpenClubDraftPrisma],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    clubs = moduleRef.get(ClubPrisma);
    bySlug = moduleRef.get(ClubBySlugPrisma);
    openDraft = moduleRef.get(OpenClubDraftPrisma);
  });

  afterAll(async () => {
    await prisma.client.club.deleteMany({ where: { id: { in: clubIds } } });
    await moduleRef.close();
  });

  test('ClubBySlugPrisma returns the record with genre ids in position order', async () => {
    const genreIds = [randomUUID(), randomUUID(), randomUUID()];
    const introVideoUrl = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    const club = await store(
      makeClub({ genreIds, city: 'Recife', introVideoUrl }),
    );

    const result = await bySlug.execute(club.props.slug!);

    expect(result.isOk).toBe(true);
    expect(result.instance).toMatchObject({
      id: club.id,
      slug: club.props.slug,
      city: 'Recife',
      introVideoUrl,
      genreIds,
      status: 'draft',
      creatorId: club.creatorId,
      publishedAt: null,
      createdAt: '2026-12-01T12:00:00.000Z',
    });
  });

  test('ClubBySlugPrisma answers null for an unknown slug and for a discarded club', async () => {
    expect(
      (await bySlug.execute(`nada-${randomUUID().slice(0, 8)}`)).instance,
    ).toBeNull();

    const club = await store(makeClub());
    await clubs.save(club.discard(new Date()).instance);

    expect((await bySlug.execute(club.props.slug!)).instance).toBeNull();
  });

  test('OpenClubDraftPrisma returns the draft, then null after discard', async () => {
    const creatorId = randomUUID();
    const club = await store(makeClub({ creatorId, genreIds: [randomUUID()] }));

    const open = await openDraft.execute(creatorId);
    expect(open.instance).toMatchObject({
      id: club.id,
      genreIds: club.props.genreIds,
    });

    await clubs.save(club.discard(new Date()).instance);
    expect((await openDraft.execute(creatorId)).instance).toBeNull();
  });

  test('OpenClubDraftPrisma returns null after the club is published', async () => {
    const creatorId = randomUUID();
    const club = await store(makeClub({ creatorId }));
    expect((await openDraft.execute(creatorId)).instance).not.toBeNull();

    await prisma.client.club.update({
      where: { id: club.id },
      data: { status: 'published', publishedAt: new Date() },
    });

    expect((await openDraft.execute(creatorId)).instance).toBeNull();
  });
});
