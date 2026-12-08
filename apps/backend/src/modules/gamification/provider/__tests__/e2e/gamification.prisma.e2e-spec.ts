import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { GoalSettings, ReadingGoal } from '@literaclubs/gamification';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { GoalSettingsPrisma } from '../../goal-settings.prisma';
import { ReadingGoalPrisma } from '../../reading-goal.prisma';

// Needs Postgres with the migrations applied. Every record gets random account UUIDs and the suite deletes only those accounts.
describe('Gamification Prisma repositories (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let readingGoals: ReadingGoalPrisma;
  let goalSettings: GoalSettingsPrisma;
  const accountIds: string[] = [];

  const trackAccount = (): string => {
    const id = randomUUID();
    accountIds.push(id);
    return id;
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [ReadingGoalPrisma, GoalSettingsPrisma],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    readingGoals = moduleRef.get(ReadingGoalPrisma);
    goalSettings = moduleRef.get(GoalSettingsPrisma);
  });

  afterAll(async () => {
    if (accountIds.length > 0) {
      await prisma.client.readingGoal.deleteMany({
        where: { accountId: { in: accountIds } },
      });
      await prisma.client.goalSettings.deleteMany({
        where: { accountId: { in: accountIds } },
      });
    }
    await moduleRef.close();
  });

  test('ReadingGoalPrisma round-trips, upserts on (accountId, year), isolates accounts/years, and deletes idempotently', async () => {
    const accountA = trackAccount();
    const accountB = trackAccount();
    const createdAt = new Date('2026-01-10T10:00:00.000Z');
    const updatedAt = new Date('2026-02-15T14:30:00.000Z');

    expect(
      (await readingGoals.findByAccountAndYear(accountA, 2026)).instance,
    ).toBeNull();

    const goalA2026 = ReadingGoal.create({
      id: randomUUID(),
      accountId: accountA,
      year: 2026,
      targetBooks: 24,
      createdAt,
      updatedAt: createdAt,
    });
    const goalA2025 = ReadingGoal.create({
      id: randomUUID(),
      accountId: accountA,
      year: 2025,
      targetBooks: 12,
      createdAt,
      updatedAt: createdAt,
    });
    const goalB2026 = ReadingGoal.create({
      id: randomUUID(),
      accountId: accountB,
      year: 2026,
      targetBooks: 36,
      createdAt,
      updatedAt: createdAt,
    });

    expect((await readingGoals.save(goalA2026)).errors).toBeFalsy();
    expect((await readingGoals.save(goalA2025)).errors).toBeFalsy();
    expect((await readingGoals.save(goalB2026)).errors).toBeFalsy();

    const loadedA2026 = await readingGoals.findByAccountAndYear(accountA, 2026);
    expect(loadedA2026.errors).toBeFalsy();
    expect(loadedA2026.instance?.id).toBe(goalA2026.id);
    expect(loadedA2026.instance?.accountId).toBe(accountA);
    expect(loadedA2026.instance?.year).toBe(2026);
    expect(loadedA2026.instance?.targetBooks).toBe(24);
    expect(loadedA2026.instance?.createdAt.toISOString()).toBe(
      createdAt.toISOString(),
    );
    expect(loadedA2026.instance?.updatedAt.toISOString()).toBe(
      createdAt.toISOString(),
    );

    const changed = goalA2026.changeTarget(30, updatedAt).instance;
    expect((await readingGoals.save(changed)).errors).toBeFalsy();

    const reloadedChanged = (
      await readingGoals.findByAccountAndYear(accountA, 2026)
    ).instance;
    expect(reloadedChanged?.id).toBe(goalA2026.id);
    expect(reloadedChanged?.targetBooks).toBe(30);
    expect(reloadedChanged?.createdAt.toISOString()).toBe(
      createdAt.toISOString(),
    );
    expect(reloadedChanged?.updatedAt.toISOString()).toBe(
      updatedAt.toISOString(),
    );

    // Saving a new entity instance for the same (accountId, year) upserts without unique violation
    const later = new Date('2026-03-01T08:00:00.000Z');
    const replacement = ReadingGoal.create({
      id: randomUUID(),
      accountId: accountA,
      year: 2026,
      targetBooks: 18,
      createdAt: later,
      updatedAt: later,
    });
    expect((await readingGoals.save(replacement)).errors).toBeFalsy();
    const afterUpsert = (
      await readingGoals.findByAccountAndYear(accountA, 2026)
    ).instance;
    expect(afterUpsert?.id).toBe(goalA2026.id);
    expect(afterUpsert?.targetBooks).toBe(18);
    expect(afterUpsert?.updatedAt.toISOString()).toBe(later.toISOString());

    // Deleting A's 2026 goal leaves A's 2025 goal and B's 2026 goal untouched, and repeating delete succeeds
    expect(
      (await readingGoals.deleteByAccountAndYear(accountA, 2026)).errors,
    ).toBeFalsy();
    expect(
      (await readingGoals.deleteByAccountAndYear(accountA, 2026)).errors,
    ).toBeFalsy();
    expect(
      (await readingGoals.findByAccountAndYear(accountA, 2026)).instance,
    ).toBeNull();
    expect(
      (await readingGoals.findByAccountAndYear(accountA, 2025)).instance
        ?.targetBooks,
    ).toBe(12);
    expect(
      (await readingGoals.findByAccountAndYear(accountB, 2026)).instance
        ?.targetBooks,
    ).toBe(36);
  });

  test('GoalSettingsPrisma returns null when absent and upserts per account', async () => {
    const accountA = trackAccount();
    const accountB = trackAccount();
    const firstAt = new Date('2026-04-01T12:00:00.000Z');
    const secondAt = new Date('2026-05-01T15:45:00.000Z');

    expect((await goalSettings.find(accountA)).instance).toBeNull();

    const disabled = GoalSettings.create({
      accountId: accountA,
      goalsEnabled: false,
      updatedAt: firstAt,
    });
    expect((await goalSettings.save(disabled)).errors).toBeFalsy();

    const loadedDisabled = await goalSettings.find(accountA);
    expect(loadedDisabled.errors).toBeFalsy();
    expect(loadedDisabled.instance?.accountId).toBe(accountA);
    expect(loadedDisabled.instance?.goalsEnabled).toBe(false);
    expect(loadedDisabled.instance?.updatedAt.toISOString()).toBe(
      firstAt.toISOString(),
    );

    // Another account has no row yet
    expect((await goalSettings.find(accountB)).instance).toBeNull();

    const reEnabled = disabled.setGoalsEnabled(true, secondAt).instance;
    expect((await goalSettings.save(reEnabled)).errors).toBeFalsy();

    const loadedEnabled = (await goalSettings.find(accountA)).instance;
    expect(loadedEnabled?.goalsEnabled).toBe(true);
    expect(loadedEnabled?.updatedAt.toISOString()).toBe(secondAt.toISOString());
  });
});
