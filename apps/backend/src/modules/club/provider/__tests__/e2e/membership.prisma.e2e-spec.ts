import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { Membership, MembershipStatus } from '@literaclubs/club';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { ClubPrisma } from '../../club.prisma';
import { MembershipPrisma } from '../../membership.prisma';
import { makeClub } from './club-fixtures';

// Needs Postgres with the migrations applied. Every record gets random UUIDs and the suite deletes only the ids it created.
describe('MembershipPrisma repository (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let clubs: ClubPrisma;
  let repo: MembershipPrisma;
  const clubIds: string[] = [];

  const newClub = async (): Promise<string> => {
    const club = makeClub();
    clubIds.push(club.id);
    await clubs.create(club);
    return club.id;
  };

  const owner = (clubId: string, accountId = randomUUID()): Membership =>
    Membership.startOwnership({
      clubId,
      accountId,
      now: new Date('2026-12-02T10:00:00.000Z'),
    }).instance;

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [ClubPrisma, MembershipPrisma],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    clubs = moduleRef.get(ClubPrisma);
    repo = moduleRef.get(MembershipPrisma);
  });

  afterAll(async () => {
    await prisma.client.membership.deleteMany({
      where: { clubId: { in: clubIds } },
    });
    await prisma.client.club.deleteMany({ where: { id: { in: clubIds } } });
    await moduleRef.close();
  });

  test('create stores the membership and its period inside the given transaction', async () => {
    const clubId = await newClub();
    const membership = owner(clubId);

    const result = await prisma.runInTransaction((tx) =>
      repo.create(membership, tx),
    );

    expect(result.isOk).toBe(true);
    const row = await prisma.client.membership.findUnique({
      where: { id: membership.id },
      include: { periods: true },
    });
    expect(row).toMatchObject({
      clubId,
      accountId: membership.props.accountId,
      role: 'owner',
      status: 'active',
      permissions: [],
    });
    expect(row?.periods).toHaveLength(1);
    expect(row?.periods[0]).toMatchObject({
      id: membership.props.periods[0].id,
      joinedAt: new Date('2026-12-02T10:00:00.000Z'),
      leftAt: null,
      exitReason: null,
    });
  });

  test('a membership written with a tx is rolled back when the transaction throws', async () => {
    const clubId = await newClub();
    const membership = owner(clubId);

    await expect(
      prisma.runInTransaction(async (tx) => {
        expect((await repo.create(membership, tx)).isOk).toBe(true);
        throw new Error('rollback');
      }),
    ).rejects.toThrow('rollback');

    expect(
      await prisma.client.membership.findUnique({
        where: { id: membership.id },
      }),
    ).toBeNull();
    expect(
      await prisma.client.membershipPeriod.count({
        where: { membershipId: membership.id },
      }),
    ).toBe(0);
  });

  test('a second membership for the same club and account fails', async () => {
    const clubId = await newClub();
    const accountId = randomUUID();
    expect((await repo.create(owner(clubId, accountId))).isOk).toBe(true);

    const duplicate = await repo.create(owner(clubId, accountId));

    expect(duplicate.isFailure).toBe(true);
  });

  test('findByClubAndAccount returns the membership with its permissions and periods', async () => {
    const clubId = await newClub();
    const accountId = randomUUID();
    const moderator = Membership.create({
      id: randomUUID(),
      clubId,
      accountId,
      role: 'moderator',
      status: MembershipStatus.Active,
      permissions: ['club.readings.manage'],
      periods: [
        {
          id: randomUUID(),
          joinedAt: new Date('2026-12-02T10:00:00.000Z'),
          leftAt: null,
          exitReason: null,
        },
      ],
      createdAt: new Date('2026-12-02T10:00:00.000Z'),
      updatedAt: new Date('2026-12-02T10:00:00.000Z'),
    });
    expect((await repo.create(moderator)).isOk).toBe(true);

    const found = await repo.findByClubAndAccount(clubId, accountId);

    expect(found.errors).toBeUndefined();
    expect(found.instance?.id).toBe(moderator.id);
    expect(found.instance?.props).toMatchObject({
      clubId,
      accountId,
      role: 'moderator',
      status: 'active',
      permissions: ['club.readings.manage'],
    });
    expect(found.instance?.isActive).toBe(true);
    expect(found.instance?.props.periods).toHaveLength(1);
    expect(found.instance?.effectivePermissions()).toEqual([
      'club.readings.manage',
    ]);
  });

  test('findByClubAndAccount returns null when the person has no membership', async () => {
    const clubId = await newClub();
    expect((await repo.create(owner(clubId))).isOk).toBe(true);

    const found = await repo.findByClubAndAccount(clubId, randomUUID());

    expect(found.isOk).toBe(true);
    expect(found.instance).toBeNull();
  });
});
