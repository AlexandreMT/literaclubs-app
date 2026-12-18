import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import {
  ClubErrors,
  ClubReading,
  ClubReadingMaterialKind,
  ClubReadingVideoRole,
} from '@literaclubs/club';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { ClubPrisma } from '../../club.prisma';
import { ClubReadingPrisma } from '../../club-reading.prisma';
import { makeClub } from './club-fixtures';
import { makeReading } from './club-reading-fixtures';

// Needs Postgres with the migrations applied. Every record gets random UUIDs and the suite deletes only the ids it created.
describe('ClubReadingPrisma repository (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let clubs: ClubPrisma;
  let repo: ClubReadingPrisma;
  const clubIds: string[] = [];

  const newClub = async (): Promise<string> => {
    const club = makeClub();
    clubIds.push(club.id);
    await clubs.create(club);
    return club.id;
  };

  const stored = async (id: string): Promise<ClubReading> => {
    const found = await repo.findById(id);
    return found.instance!;
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [ClubPrisma, ClubReadingPrisma],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    clubs = moduleRef.get(ClubPrisma);
    repo = moduleRef.get(ClubReadingPrisma);
  });

  afterAll(async () => {
    await prisma.client.clubReading.deleteMany({
      where: { clubId: { in: clubIds } },
    });
    await prisma.client.club.deleteMany({ where: { id: { in: clubIds } } });
    await moduleRef.close();
  });

  it('round-trips a reading with its stages and materials', async () => {
    const clubId = await newClub();
    const reading = makeReading(clubId);

    const created = await repo.create(reading);
    const found = await repo.findById(reading.id);

    expect(created.isOk).toBe(true);
    // A material keeps no `updatedAt` of its own, so the entity stamps one on load.
    const withoutStamps = (value: ClubReading) =>
      value.materials.map(({ updatedAt: _stamp, ...material }) => material);
    expect({ ...found.instance?.props, materials: undefined }).toEqual({
      ...reading.props,
      materials: undefined,
    });
    expect(withoutStamps(found.instance!)).toEqual(withoutStamps(reading));
    expect(found.instance?.startsOn).toBe('2026-11-22');
    expect(found.instance?.stages.map((stage) => stage.chapterFrom)).toEqual([
      null,
      5,
      null,
    ]);
  });

  it('round-trips a video material with its videoRole', async () => {
    const clubId = await newClub();
    const reading = makeReading(clubId, {
      materials: [
        {
          id: randomUUID(),
          stageId: null,
          kind: ClubReadingMaterialKind.Video,
          title: 'Gravação da conversa',
          description: null,
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          mediaId: null,
          videoRole: ClubReadingVideoRole.Recording,
          addedBy: randomUUID(),
          createdAt: new Date('2026-12-01T12:00:00.000Z'),
        },
      ],
    });

    const created = await repo.create(reading);
    const found = await repo.findById(reading.id);

    expect(created.isOk).toBe(true);
    expect(found.instance?.materials[0]).toMatchObject({
      kind: ClubReadingMaterialKind.Video,
      url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      mediaId: null,
      videoRole: ClubReadingVideoRole.Recording,
    });
  });

  it('finds a live reading by club and slug, not in another club', async () => {
    const clubId = await newClub();
    const reading = makeReading(clubId);
    await repo.create(reading);

    const found = await repo.findLiveBySlug(clubId, reading.slug);
    const other = await repo.findLiveBySlug(await newClub(), reading.slug);

    expect(found.instance?.id).toBe(reading.id);
    expect(other.instance).toBeNull();
  });

  it('saves a removed stage: positions stay 1, 2 and its materials go', async () => {
    const clubId = await newClub();
    const reading = makeReading(clubId);
    await repo.create(reading);
    const now = new Date('2026-12-02T09:00:00.123Z');
    const removed = reading.removeStage(reading.stages[1].id!, now);

    const saved = await repo.save(removed.instance.reading, reading.updatedAt!);
    const after = await stored(reading.id);

    expect(saved.isOk).toBe(true);
    expect(after.stages.map((stage) => stage.position)).toEqual([1, 2]);
    expect(after.stages.map((stage) => stage.id)).toEqual([
      reading.stages[0].id,
      reading.stages[2].id,
    ]);
    expect(after.materials.map((material) => material.title)).toEqual([
      'Guia de leitura',
    ]);
    expect(after.updatedAt).toEqual(now);
  });

  it('answers CLUB_READING_CONFLICT for a stale updatedAt and changes nothing', async () => {
    const clubId = await newClub();
    const reading = makeReading(clubId);
    await repo.create(reading);
    const mine = reading.conclude(new Date('2026-12-02T09:00:00.000Z'));

    const stale = await repo.save(
      mine.instance,
      new Date('2026-11-30T00:00:00.000Z'),
    );
    const almost = await repo.save(
      mine.instance,
      new Date(reading.updatedAt!.getTime() + 1),
    );

    expect(stale.errors).toContain(ClubErrors.CLUB_READING_CONFLICT);
    expect(almost.errors).toContain(ClubErrors.CLUB_READING_CONFLICT);
    const after = await stored(reading.id);
    expect(after.concludedAt).toBeNull();
    expect(after.updatedAt).toEqual(reading.updatedAt);
  });

  it('lets only one of two concurrent saves win', async () => {
    const clubId = await newClub();
    const reading = makeReading(clubId);
    await repo.create(reading);
    const first = reading.conclude(new Date('2026-12-02T09:00:00.000Z'));
    const second = reading.remove(new Date('2026-11-25T09:00:00.000Z'));

    const results = await Promise.all([
      repo.save(first.instance, reading.updatedAt!),
      repo.save(second.instance, reading.updatedAt!),
    ]);

    expect(results.filter((result) => result.isOk)).toHaveLength(1);
    expect(results.find((result) => result.isFailure)?.errors).toContain(
      ClubErrors.CLUB_READING_CONFLICT,
    );
  });

  it('refuses a second live reading with the same slug in a club', async () => {
    const clubId = await newClub();
    const first = makeReading(clubId, { slug: 'dom-casmurro' });
    const second = makeReading(clubId, { slug: 'dom-casmurro' });
    await repo.create(first);

    const result = await repo.create(second);

    expect(result.errors).toContain(ClubErrors.CLUB_READING_SLUG_TAKEN);
    expect((await repo.findById(second.id)).instance).toBeNull();
  });

  it('accepts the same slug in another club or after a soft delete', async () => {
    const clubId = await newClub();
    const first = makeReading(clubId, { slug: 'iracema' });
    await repo.create(first);

    const otherClub = await repo.create(
      makeReading(await newClub(), { slug: 'iracema' }),
    );
    const removed = first.remove(new Date('2026-11-25T09:00:00.000Z'));
    await repo.save(removed.instance, first.updatedAt!);
    const again = await repo.create(makeReading(clubId, { slug: 'iracema' }));

    expect(otherClub.isOk).toBe(true);
    expect(again.isOk).toBe(true);
    expect((await repo.findById(first.id)).instance).toBeNull();
  });

  it('returns only the slugs a live reading of the club holds', async () => {
    const clubId = await newClub();
    const taken = makeReading(clubId, { slug: 'o-cortico' });
    const removed = makeReading(clubId, { slug: 'vidas-secas' });
    await repo.create(taken);
    await repo.create(removed);
    await repo.save(
      removed.remove(new Date('2026-11-25T09:00:00.000Z')).instance,
      removed.updatedAt!,
    );
    const elsewhere = makeReading(await newClub(), { slug: 'senhora' });
    await repo.create(elsewhere);

    const result = await repo.findLiveSlugs(clubId, [
      'o-cortico',
      'vidas-secas',
      'senhora',
      'livre',
    ]);

    expect(result.instance).toEqual(['o-cortico']);
  });
});
