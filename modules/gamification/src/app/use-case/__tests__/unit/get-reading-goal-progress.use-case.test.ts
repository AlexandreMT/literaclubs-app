import { GetReadingGoalProgress, SetGoalsEnabled, SetReadingGoal } from '../../../../index';
import { FakeCountFinishedReadingsQuery } from '../mock/fake-count-finished-readings.query';
import { InMemoryGoalSettingsRepository } from '../mock/in-memory-goal-settings.repository';
import { InMemoryReadingGoalRepository } from '../mock/in-memory-reading-goal.repository';

const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';

describe('GetReadingGoalProgress', () => {
  let goals: InMemoryReadingGoalRepository;
  let settings: InMemoryGoalSettingsRepository;
  let count: FakeCountFinishedReadingsQuery;
  let now: Date;
  let setGoal: SetReadingGoal;
  let setEnabled: SetGoalsEnabled;
  let useCase: GetReadingGoalProgress;

  beforeEach(() => {
    goals = new InMemoryReadingGoalRepository();
    settings = new InMemoryGoalSettingsRepository();
    count = new FakeCountFinishedReadingsQuery();
    now = new Date('2026-12-07T12:00:00Z');
    const clock = () => now;
    setGoal = new SetReadingGoal(goals, settings, count, clock);
    setEnabled = new SetGoalsEnabled(settings, clock);
    useCase = new GetReadingGoalProgress(goals, settings, count, clock);
  });

  test('progress joins the stored target and the library count', async () => {
    count.answers(14);
    await setGoal.execute({ accountId: ACCOUNT_ID, year: 2026, targetBooks: 24 });

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      year: 2026,
      enabled: true,
      target: 24,
      finished: 14,
      reached: false,
    });
  });

  test('returns enabled true without target when no goal is set', async () => {
    count.answers(6);

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      year: 2026,
      enabled: true,
      finished: 6,
      reached: false,
    });
    expect('target' in out.instance).toBe(false);
  });

  test('reached is computed, not stored', async () => {
    await setGoal.execute({ accountId: ACCOUNT_ID, year: 2026, targetBooks: 24 });

    count.answers(24);
    expect((await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 })).instance).toEqual({
      year: 2026,
      enabled: true,
      target: 24,
      finished: 24,
      reached: true,
    });

    count.answers(23);
    expect((await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 })).instance).toEqual({
      year: 2026,
      enabled: true,
      target: 24,
      finished: 23,
      reached: false,
    });
  });

  test('goals off hide the target even when a goal is stored and finished exceeds target', async () => {
    count.answers(30);
    await setGoal.execute({ accountId: ACCOUNT_ID, year: 2026, targetBooks: 24 });
    await setEnabled.execute({ accountId: ACCOUNT_ID, goalsEnabled: false });

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      year: 2026,
      enabled: false,
      finished: 30,
      reached: false,
    });
    expect('target' in out.instance).toBe(false);
  });

  test('re-enabling goals restores the stored target in progress', async () => {
    count.answers(14);
    await setGoal.execute({ accountId: ACCOUNT_ID, year: 2026, targetBooks: 24 });
    await setEnabled.execute({ accountId: ACCOUNT_ID, goalsEnabled: false });
    await setEnabled.execute({ accountId: ACCOUNT_ID, goalsEnabled: true });

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 });

    expect(out.isOk).toBe(true);
    expect(out.instance).toEqual({
      year: 2026,
      enabled: true,
      target: 24,
      finished: 14,
      reached: false,
    });
  });

  test('a count failure fails the query', async () => {
    count.failWith = 'COUNT_QUERY_FAILED';

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 });

    expect(out.isFailure).toBe(true);
    expect(out.errors).toEqual(['COUNT_QUERY_FAILED']);
  });

  test('rejects invalid or empty accountId before calling repositories or count query', async () => {
    expect((await useCase.execute({ accountId: 'not-a-uuid', year: 2026 })).errors).toEqual(['INVALID_ID']);
    expect((await useCase.execute({ accountId: '', year: 2026 })).errors).toEqual(['INVALID_ID']);
    expect(settings.findCalls).toEqual([]);
    expect(goals.findCalls).toEqual([]);
    expect(count.calls).toEqual([]);
  });

  test('validates year against injected clock', async () => {
    expect((await useCase.execute({ accountId: ACCOUNT_ID, year: 1999 })).errors).toEqual(['GOAL_YEAR_INVALID']);
    expect((await useCase.execute({ accountId: ACCOUNT_ID, year: 2028 })).errors).toEqual(['GOAL_YEAR_INVALID']);
    expect(count.calls).toEqual([]);
  });

  test('propagates repository failures', async () => {
    settings.failOnFind = 'SETTINGS_FIND_FAILED';
    expect((await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 })).errors).toEqual(['SETTINGS_FIND_FAILED']);
    settings.failOnFind = undefined;

    goals.failOnFind = 'GOAL_FIND_FAILED';
    expect((await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 })).errors).toEqual(['GOAL_FIND_FAILED']);
  });
});
