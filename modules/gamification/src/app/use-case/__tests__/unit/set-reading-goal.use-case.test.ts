import { GoalSettings, SetReadingGoal } from '../../../../index';
import { FakeCountFinishedReadingsQuery } from '../mock/fake-count-finished-readings.query';
import { InMemoryGoalSettingsRepository } from '../mock/in-memory-goal-settings.repository';
import { InMemoryReadingGoalRepository } from '../mock/in-memory-reading-goal.repository';

const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';

describe('SetReadingGoal', () => {
  let goals: InMemoryReadingGoalRepository;
  let settings: InMemoryGoalSettingsRepository;
  let count: FakeCountFinishedReadingsQuery;
  let now: Date;
  let useCase: SetReadingGoal;

  beforeEach(() => {
    goals = new InMemoryReadingGoalRepository();
    settings = new InMemoryGoalSettingsRepository();
    count = new FakeCountFinishedReadingsQuery();
    now = new Date('2026-12-07T12:00:00Z');
    useCase = new SetReadingGoal(goals, settings, count, () => now);
  });

  test('creates a reading goal and returns progress joined with library count', async () => {
    count.answers(14);

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026, targetBooks: 24 });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      year: 2026,
      enabled: true,
      target: 24,
      finished: 14,
      reached: false,
    });
    expect(goals.all()).toHaveLength(1);
    const saved = goals.all()[0]!;
    expect(saved.accountId).toBe(ACCOUNT_ID);
    expect(saved.year).toBe(2026);
    expect(saved.targetBooks).toBe(24);
    expect(saved.createdAt).toEqual(now);
    expect(saved.updatedAt).toEqual(now);
  });

  test('setting twice replaces the target while keeping goal identity and createdAt', async () => {
    count.answers(20);
    await useCase.execute({ accountId: ACCOUNT_ID, year: 2026, targetBooks: 24 });
    const first = goals.all()[0]!;

    now = new Date('2026-12-08T09:00:00Z');
    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026, targetBooks: 18 });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      year: 2026,
      enabled: true,
      target: 18,
      finished: 20,
      reached: true,
    });
    expect(goals.all()).toHaveLength(1);
    const updated = goals.all()[0]!;
    expect(updated.id).toBe(first.id);
    expect(updated.createdAt).toEqual(first.createdAt);
    expect(updated.updatedAt).toEqual(now);
    expect(updated.targetBooks).toBe(18);
  });

  test('normalizes uppercase accountId', async () => {
    count.answers(2);

    const out = await useCase.execute({ accountId: ACCOUNT_ID.toUpperCase(), year: 2026, targetBooks: 5 });

    expect(out.isOk).toBe(true);
    expect(goals.all()[0]!.accountId).toBe(ACCOUNT_ID);
    expect(count.calls).toEqual([{ accountId: ACCOUNT_ID, year: 2026 }]);
  });

  test('omits target and keeps reached false when goals are off', async () => {
    await settings.save(GoalSettings.create({ accountId: ACCOUNT_ID, goalsEnabled: false, updatedAt: now }));
    count.answers(30);

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026, targetBooks: 12 });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      year: 2026,
      enabled: false,
      finished: 30,
      reached: false,
    });
    expect('target' in out.instance).toBe(false);
    expect(goals.all()[0]!.targetBooks).toBe(12);
  });

  test('rejects invalid accountId before touching repositories or query', async () => {
    const out = await useCase.execute({ accountId: 'not-a-uuid', year: 2026, targetBooks: 12 });

    expect(out.isFailure).toBe(true);
    expect(out.errors).toEqual(['INVALID_ID']);
    expect(goals.findCalls).toEqual([]);
    expect(settings.findCalls).toEqual([]);
    expect(count.calls).toEqual([]);
  });

  test('rejects empty accountId', async () => {
    const out = await useCase.execute({ accountId: '', year: 2026, targetBooks: 12 });

    expect(out.isFailure).toBe(true);
    expect(out.errors).toEqual(['INVALID_ID']);
  });

  test('validates year against injected UTC clock', async () => {
    expect((await useCase.execute({ accountId: ACCOUNT_ID, year: 2027, targetBooks: 10 })).isOk).toBe(true);

    const tooFar = await useCase.execute({ accountId: ACCOUNT_ID, year: 2028, targetBooks: 10 });
    expect(tooFar.isFailure).toBe(true);
    expect(tooFar.errors).toEqual(['GOAL_YEAR_INVALID']);

    const tooEarly = await useCase.execute({ accountId: ACCOUNT_ID, year: 1999, targetBooks: 10 });
    expect(tooEarly.isFailure).toBe(true);
    expect(tooEarly.errors).toEqual(['GOAL_YEAR_INVALID']);
  });

  test.each([0, -1, 2.5, 1001])('rejects invalid targetBooks %s', async (targetBooks) => {
    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026, targetBooks });

    expect(out.isFailure).toBe(true);
    expect(out.errors).toEqual(['GOAL_TARGET_INVALID']);
    expect(goals.all()).toEqual([]);
  });

  test('propagates repository and count query failures', async () => {
    goals.failOnFind = 'GOAL_FIND_FAILED';
    expect((await useCase.execute({ accountId: ACCOUNT_ID, year: 2026, targetBooks: 10 })).errors).toEqual([
      'GOAL_FIND_FAILED',
    ]);
    goals.failOnFind = undefined;

    goals.failOnSave = 'GOAL_SAVE_FAILED';
    expect((await useCase.execute({ accountId: ACCOUNT_ID, year: 2026, targetBooks: 10 })).errors).toEqual([
      'GOAL_SAVE_FAILED',
    ]);
    goals.failOnSave = undefined;

    settings.failOnFind = 'SETTINGS_FIND_FAILED';
    expect((await useCase.execute({ accountId: ACCOUNT_ID, year: 2026, targetBooks: 10 })).errors).toEqual([
      'SETTINGS_FIND_FAILED',
    ]);
    settings.failOnFind = undefined;

    count.failWith = 'COUNT_FAILED';
    expect((await useCase.execute({ accountId: ACCOUNT_ID, year: 2026, targetBooks: 10 })).errors).toEqual([
      'COUNT_FAILED',
    ]);
  });
});
