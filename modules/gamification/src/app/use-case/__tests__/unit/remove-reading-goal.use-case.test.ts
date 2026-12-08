import { ReadingGoal, RemoveReadingGoal } from '../../../../index';
import { InMemoryReadingGoalRepository } from '../mock/in-memory-reading-goal.repository';

const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '22222222-2222-4222-8222-222222222222';
const GOAL_1 = '33333333-3333-4333-8333-333333333331';
const GOAL_2 = '33333333-3333-4333-8333-333333333332';
const GOAL_3 = '33333333-3333-4333-8333-333333333333';

describe('RemoveReadingGoal', () => {
  let goals: InMemoryReadingGoalRepository;
  let now: Date;
  let useCase: RemoveReadingGoal;

  beforeEach(() => {
    goals = new InMemoryReadingGoalRepository();
    now = new Date('2026-12-07T12:00:00Z');
    useCase = new RemoveReadingGoal(goals, () => now);
  });

  test('removes the goal for the requested account and year only', async () => {
    await goals.save(ReadingGoal.create({ id: GOAL_1, accountId: ACCOUNT_ID, year: 2026, targetBooks: 12 }));
    await goals.save(ReadingGoal.create({ id: GOAL_2, accountId: ACCOUNT_ID, year: 2025, targetBooks: 10 }));
    await goals.save(ReadingGoal.create({ id: GOAL_3, accountId: OTHER_ACCOUNT_ID, year: 2026, targetBooks: 20 }));

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 });

    expect(out.isOk).toBe(true);
    expect(goals.deleteCalls).toEqual([{ accountId: ACCOUNT_ID, year: 2026 }]);
    expect((await goals.findByAccountAndYear(ACCOUNT_ID, 2026)).instance).toBeNull();
    expect((await goals.findByAccountAndYear(ACCOUNT_ID, 2025)).instance?.id).toBe(GOAL_2);
    expect((await goals.findByAccountAndYear(OTHER_ACCOUNT_ID, 2026)).instance?.id).toBe(GOAL_3);
  });

  test('succeeds when no goal exists for that year', async () => {
    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 });

    expect(out.isOk).toBe(true);
    expect(goals.deleteCalls).toEqual([{ accountId: ACCOUNT_ID, year: 2026 }]);
  });

  test('normalizes uppercase accountId', async () => {
    const out = await useCase.execute({ accountId: ACCOUNT_ID.toUpperCase(), year: 2026 });

    expect(out.isOk).toBe(true);
    expect(goals.deleteCalls).toEqual([{ accountId: ACCOUNT_ID, year: 2026 }]);
  });

  test('rejects invalid or empty accountId before calling repository', async () => {
    expect((await useCase.execute({ accountId: 'invalid', year: 2026 })).errors).toEqual(['INVALID_ID']);
    expect((await useCase.execute({ accountId: '', year: 2026 })).errors).toEqual(['INVALID_ID']);
    expect(goals.deleteCalls).toEqual([]);
  });

  test('validates year against injected clock', async () => {
    expect((await useCase.execute({ accountId: ACCOUNT_ID, year: 1999 })).errors).toEqual(['GOAL_YEAR_INVALID']);
    expect((await useCase.execute({ accountId: ACCOUNT_ID, year: 2028 })).errors).toEqual(['GOAL_YEAR_INVALID']);
    expect(goals.deleteCalls).toEqual([]);
  });

  test('propagates repository delete failure', async () => {
    goals.failOnDelete = 'DELETE_FAILED';

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 });

    expect(out.isFailure).toBe(true);
    expect(out.errors).toEqual(['DELETE_FAILED']);
  });
});
