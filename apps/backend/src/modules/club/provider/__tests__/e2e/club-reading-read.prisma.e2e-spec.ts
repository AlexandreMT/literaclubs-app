import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import {
  ClubReadingMaterialKind,
  ClubReadingVideoRole,
} from '@literaclubs/club';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { ClubPrisma } from '../../club.prisma';
import { ClubReadingPrisma } from '../../club-reading.prisma';
import {
  ClubReadingBySlugPrisma,
  CurrentClubReadingsPrisma,
} from '../../club-reading-read.prisma';
import { makeClub } from './club-fixtures';
import { makeReading } from './club-reading-fixtures';

// Needs Postgres with the migrations applied. Every record gets random UUIDs and the suite deletes only the ids it created.
describe('Club reading read queries (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let clubs: ClubPrisma;
  let repo: ClubReadingPrisma;
  let bySlug: ClubReadingBySlugPrisma;
  let current: CurrentClubReadingsPrisma;
  const clubIds: string[] = [];

  const newClub = async (): Promise<string> => {
    const club = makeClub();
    clubIds.push(club.id);
    await clubs.create(club);
    return club.id;
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [
        ClubPrisma,
        ClubReadingPrisma,
        ClubReadingBySlugPrisma,
        CurrentClubReadingsPrisma,
      ],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    clubs = moduleRef.get(ClubPrisma);
    repo = moduleRef.get(ClubReadingPrisma);
    bySlug = moduleRef.get(ClubReadingBySlugPrisma);
    current = moduleRef.get(CurrentClubReadingsPrisma);
  });

  afterAll(async () => {
    await prisma.client.clubReading.deleteMany({
      where: { clubId: { in: clubIds } },
    });
    await prisma.client.club.deleteMany({ where: { id: { in: clubIds } } });
    await moduleRef.close();
  });

  it('returns the record of a live reading, concluded or not, with ordered stages and materials', async () => {
    const clubId = await newClub();
    const reading = makeReading(clubId);
    await repo.create(reading);
    const concluded = reading.conclude(new Date('2026-12-14T10:00:00.000Z'));
    await repo.save(concluded.instance, reading.updatedAt!);

    const result = await bySlug.execute(clubId, reading.slug);

    const record = result.instance!;
    expect(record.id).toBe(reading.id);
    expect(record.startsOn).toBe('2026-11-22');
    expect(record.concludedAt).toBe('2026-12-14T10:00:00.000Z');
    expect(record.updatedAt).toBe('2026-12-14T10:00:00.000Z');
    expect(record.stages.map((stage) => stage.position)).toEqual([1, 2, 3]);
    expect(record.stages[1]).toEqual({
      id: reading.stages[1].id,
      position: 2,
      pageFrom: 101,
      pageTo: 200,
      chapterFrom: 5,
      chapterTo: 8,
      discussionAt: '2026-12-06T22:00:00.000Z',
    });
    expect(record.materials.map((material) => material.title)).toEqual([
      'Guia de leitura',
      'Resumo',
    ]);
    expect(record.materials[0]).toMatchObject({
      stageId: null,
      kind: 'link',
      description: 'Um guia',
      url: 'https://example.com/guia',
      mediaId: null,
      videoRole: null,
      createdAt: '2026-12-01T12:00:00.000Z',
    });
  });

  it('returns a video material with its videoRole', async () => {
    const clubId = await newClub();
    const reading = makeReading(clubId, {
      materials: [
        {
          id: randomUUID(),
          stageId: null,
          kind: ClubReadingMaterialKind.Video,
          title: 'Encontro ao vivo',
          description: null,
          url: 'https://youtu.be/dQw4w9WgXcQ',
          mediaId: null,
          videoRole: ClubReadingVideoRole.Live,
          addedBy: randomUUID(),
          createdAt: new Date('2026-12-01T12:00:00.000Z'),
        },
      ],
    });
    await repo.create(reading);

    const result = await bySlug.execute(clubId, reading.slug);

    expect(result.instance?.materials[0]).toMatchObject({
      kind: ClubReadingMaterialKind.Video,
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      mediaId: null,
      videoRole: ClubReadingVideoRole.Live,
    });
  });

  it('answers null for a deleted reading, an unknown slug or another club', async () => {
    const clubId = await newClub();
    const reading = makeReading(clubId);
    await repo.create(reading);
    const other = makeReading(clubId);
    await repo.create(other);
    await repo.save(
      other.remove(new Date('2026-11-25T09:00:00.000Z')).instance,
      other.updatedAt!,
    );

    expect((await bySlug.execute(clubId, other.slug)).instance).toBeNull();
    expect((await bySlug.execute(clubId, 'nada')).instance).toBeNull();
    expect(
      (await bySlug.execute(await newClub(), reading.slug)).instance,
    ).toBeNull();
  });

  it('lists the current readings without materials, skipping concluded and deleted ones', async () => {
    const clubId = await newClub();
    const open = makeReading(clubId);
    const concluded = makeReading(clubId);
    const removed = makeReading(clubId);
    for (const reading of [open, concluded, removed]) {
      await repo.create(reading);
    }
    await repo.save(
      concluded.conclude(new Date('2026-12-14T10:00:00.000Z')).instance,
      concluded.updatedAt!,
    );
    await repo.save(
      removed.remove(new Date('2026-11-25T09:00:00.000Z')).instance,
      removed.updatedAt!,
    );
    await repo.create(makeReading(await newClub()));

    const result = await current.execute(clubId);

    expect(result.instance?.map((record) => record.id)).toEqual([open.id]);
    expect(result.instance?.[0].materials).toEqual([]);
    expect(result.instance?.[0].stages).toHaveLength(3);
  });
});
