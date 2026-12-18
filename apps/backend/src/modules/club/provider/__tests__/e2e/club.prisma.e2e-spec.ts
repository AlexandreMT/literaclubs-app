import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import {
  AgeRange,
  Club,
  ClubErrors,
  ClubFormat,
  ClubStatus,
  ClubStep,
  ClubType,
  ClubVisibility,
  JoinPolicy,
  MeetingCadence,
} from '@literaclubs/club';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { ClubPrisma } from '../../club.prisma';
import { makeClub } from './club-fixtures';

// Needs Postgres with the migrations applied. Every record gets random UUIDs and the suite deletes only the ids it created.
describe('ClubPrisma repository (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repo: ClubPrisma;
  const clubIds: string[] = [];

  const track = (club: Club): Club => {
    clubIds.push(club.id);
    return club;
  };

  const slugOf = () => `club-${randomUUID().slice(0, 8)}`;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [ClubPrisma],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repo = moduleRef.get(ClubPrisma);
  });

  afterAll(async () => {
    await prisma.client.club.deleteMany({ where: { id: { in: clubIds } } });
    await moduleRef.close();
  });

  test('create and findById round-trip every field, with genres in order', async () => {
    const genreIds = [randomUUID(), randomUUID(), randomUUID()];
    const club = track(
      makeClub({
        slugCustomized: true,
        description: 'Lemos um livro por mês.',
        coverMediaId: randomUUID(),
        introVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        clubType: ClubType.GENERAL,
        genreIds,
        primaryLanguage: 'pt',
        countryCode: 'BR',
        city: 'Recife',
        audience: 'Quem gosta de ler',
        ageRange: AgeRange.FROM_18_TO_29,
        format: ClubFormat.ONLINE,
        meetingCadence: MeetingCadence.MONTHLY,
        timeZone: 'America/Recife',
        visibility: ClubVisibility.PUBLIC,
        joinPolicy: JoinPolicy.APPROVAL,
        memberLimit: 25,
        rules: 'Respeito acima de tudo.',
        memberCount: 0,
        furthestStep: ClubStep.ACCESS,
        publishedAt: new Date('2026-12-02T10:00:00.000Z'),
      }),
    );

    expect((await repo.create(club)).isOk).toBe(true);
    const found = await repo.findById(club.id);

    expect(found.isOk).toBe(true);
    expect(found.instance?.props).toEqual(club.props);
    expect(found.instance?.props.genreIds).toEqual(genreIds);
  });

  test('findById answers null for an unknown id and for a discarded club', async () => {
    expect((await repo.findById(randomUUID())).instance).toBeNull();

    const club = track(makeClub());
    await repo.create(club);
    const discarded = club.discard(new Date());
    await repo.save(discarded.instance);

    expect((await repo.findById(club.id)).instance).toBeNull();
  });

  test('save replaces the genres in their new order and updates the columns', async () => {
    const [a, b, c] = [randomUUID(), randomUUID(), randomUUID()];
    const club = track(makeClub({ genreIds: [a, b] }));
    await repo.create(club);

    const next = club.saveStep(
      { step: 'audience', genreIds: [c, b, a], city: 'Olinda' },
      true,
      new Date('2026-12-03T00:00:00.000Z'),
    );
    expect((await repo.save(next.instance)).isOk).toBe(true);

    const found = await repo.findById(club.id);
    expect(found.instance?.props.genreIds).toEqual([c, b, a]);
    expect(found.instance?.props.city).toBe('Olinda');
    expect(found.instance?.props.furthestStep).toBe('meetings');
  });

  test('findOpenDraftOf ignores discarded and published clubs', async () => {
    const creatorId = randomUUID();
    expect((await repo.findOpenDraftOf(creatorId)).instance).toBeNull();

    const draft = track(makeClub({ creatorId }));
    await repo.create(draft);
    expect((await repo.findOpenDraftOf(creatorId)).instance?.id).toBe(draft.id);

    await repo.save(draft.discard(new Date()).instance);
    expect((await repo.findOpenDraftOf(creatorId)).instance).toBeNull();

    const published = track(
      makeClub({
        creatorId,
        status: ClubStatus.PUBLISHED,
        publishedAt: new Date(),
        memberCount: 1,
      }),
    );
    await repo.create(published);
    expect((await repo.findOpenDraftOf(creatorId)).instance).toBeNull();
  });

  test('findSlugHolders lists live holders only', async () => {
    const live = track(makeClub());
    const gone = track(makeClub());
    await repo.create(live);
    await repo.create(gone);
    await repo.save(gone.discard(new Date()).instance);
    const free = slugOf();

    const holders = await repo.findSlugHolders([
      live.props.slug!,
      gone.props.slug!,
      free,
    ]);

    expect(holders.instance).toEqual([
      { slug: live.props.slug, clubId: live.id },
    ]);
  });

  test('a second open draft for the same creator fails create with CLUB_DRAFT_EXISTS', async () => {
    const creatorId = randomUUID();
    await repo.create(track(makeClub({ creatorId })));

    const second = await repo.create(track(makeClub({ creatorId })));

    expect(second.isFailure).toBe(true);
    expect(second.errors).toContain(ClubErrors.CLUB_DRAFT_EXISTS);
  });

  test('two simultaneous drafts by the same creator leave one draft and one CLUB_DRAFT_EXISTS', async () => {
    const creatorId = randomUUID();

    const results = await Promise.all([
      repo.create(track(makeClub({ creatorId }))),
      repo.create(track(makeClub({ creatorId }))),
    ]);

    expect(results.filter((result) => result.isOk)).toHaveLength(1);
    const failed = results.find((result) => result.isFailure);
    expect(failed?.errors).toContain(ClubErrors.CLUB_DRAFT_EXISTS);
  });

  test('create with a slug that is already live fails with CLUB_SLUG_TAKEN', async () => {
    const slug = slugOf();
    await repo.create(track(makeClub({ slug })));

    const result = await repo.create(track(makeClub({ slug })));

    expect(result.errors).toContain(ClubErrors.CLUB_SLUG_TAKEN);
  });

  test('two drafts by different creators saving the same slug: the second save fails with CLUB_SLUG_TAKEN', async () => {
    const slug = slugOf();
    const first = track(makeClub({ slug }));
    const second = track(makeClub({ slug: null }));
    await repo.create(first);
    await repo.create(second);

    const claim = second.assignSlug(slug, true, new Date());
    const result = await repo.save(claim.instance);

    expect(result.isFailure).toBe(true);
    expect(result.errors).toContain(ClubErrors.CLUB_SLUG_TAKEN);
  });

  test('save maps a second open draft to CLUB_DRAFT_EXISTS', async () => {
    const creatorId = randomUUID();
    const published = track(
      makeClub({
        creatorId,
        status: ClubStatus.PUBLISHED,
        publishedAt: new Date(),
        memberCount: 1,
      }),
    );
    const draft = track(makeClub({ creatorId }));
    await repo.create(published);
    await repo.create(draft);
    expect((await repo.findOpenDraftOf(creatorId)).instance?.id).toBe(draft.id);

    // Re-opening the published club as a draft would break the one-draft index.
    const reopened = Club.create({
      ...published.props,
      status: ClubStatus.DRAFT,
      publishedAt: null,
    });
    const result = await repo.save(reopened);

    expect(result.errors).toContain(ClubErrors.CLUB_DRAFT_EXISTS);
  });

  test('a discarded draft frees its slug for a new club', async () => {
    const slug = slugOf();
    const old = track(makeClub({ slug }));
    await repo.create(old);
    await repo.save(old.discard(new Date()).instance);

    const fresh = track(makeClub({ slug }));
    const result = await repo.create(fresh);

    expect(result.isOk).toBe(true);
    expect((await repo.findById(fresh.id)).instance?.props.slug).toBe(slug);
  });

  test('a write made with a tx is rolled back when the transaction throws', async () => {
    const created = track(makeClub());
    const saved = track(makeClub());
    await repo.create(saved);
    const renamed = saved.saveStep(
      { step: 'identity', name: 'Outro nome' },
      false,
      new Date(),
    );

    await expect(
      prisma.runInTransaction(async (tx) => {
        expect((await repo.create(created, tx)).isOk).toBe(true);
        expect((await repo.save(renamed.instance, tx)).isOk).toBe(true);
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');

    expect((await repo.findById(created.id)).instance).toBeNull();
    expect((await repo.findById(saved.id)).instance?.props.name).toBe(
      'Clube do Livro',
    );
  });
});
