import {
  GOAL_TARGET_MAX,
  GOAL_TARGET_MIN,
  GOAL_YEAR_MIN,
  GamificationErrors,
  GoalTarget,
  GoalYear,
  ReadingGoal,
  isGamificationErrorCode,
} from '../../../../index';

const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
const GOAL_ID = '22222222-2222-4222-8222-222222222222';
const NOW = new Date('2026-12-07T12:00:00Z');

describe('GamificationErrors and constants', () => {
  test('exports the expected limits', () => {
    expect(GOAL_TARGET_MIN).toBe(1);
    expect(GOAL_TARGET_MAX).toBe(1000);
    expect(GOAL_YEAR_MIN).toBe(2000);
  });

  test('recognizes every gamification error code', () => {
    expect(GamificationErrors).toEqual({
      GOAL_TARGET_INVALID: 'GOAL_TARGET_INVALID',
      GOAL_YEAR_INVALID: 'GOAL_YEAR_INVALID',
    });
    for (const code of Object.values(GamificationErrors)) {
      expect(isGamificationErrorCode(code)).toBe(true);
    }
    expect(isGamificationErrorCode('UNKNOWN_ERROR')).toBe(false);
  });
});

describe('GoalTarget', () => {
  test.each([0, -3, 2.5, 1001, Number.NaN, Number.POSITIVE_INFINITY])('target %s is invalid', (n) => {
    const result = GoalTarget.tryCreate(n);
    expect(result.isFailure).toBe(true);
    expect(result.errors).toEqual(['GOAL_TARGET_INVALID']);
  });

  test.each([1, 12, 1000])('target %s is valid', (n) => {
    const result = GoalTarget.tryCreate(n);
    expect(result.isOk).toBe(true);
    expect(result.instance.value).toBe(n);
    expect(GoalTarget.create(n).value).toBe(n);
  });

  test('create throws when invalid', () => {
    expect(() => GoalTarget.create(0)).toThrow();
  });
});

describe('GoalYear', () => {
  test('next year is allowed in December, the one after is not', () => {
    const now = new Date('2026-12-07T12:00:00Z');
    expect(GoalYear.tryCreate(2027, now).isOk).toBe(true);
    expect(GoalYear.tryCreate(2028, now).errors).toEqual(['GOAL_YEAR_INVALID']);
    expect(GoalYear.tryCreate(1999, now).errors).toEqual(['GOAL_YEAR_INVALID']);
  });

  test('uses UTC year of now rather than local offset', () => {
    const utc2026 = new Date('2027-01-01T01:00:00+03:00'); // 2026-12-31T22:00:00Z
    expect(GoalYear.tryCreate(2027, utc2026).isOk).toBe(true);
    expect(GoalYear.tryCreate(2028, utc2026).errors).toEqual(['GOAL_YEAR_INVALID']);
  });

  test('accepts minimum year and rejects non-integers or invalid dates', () => {
    expect(GoalYear.tryCreate(2000, NOW).isOk).toBe(true);
    expect(GoalYear.tryCreate(2026.5, NOW).errors).toEqual(['GOAL_YEAR_INVALID']);
    expect(GoalYear.tryCreate(Number.NaN, NOW).errors).toEqual(['GOAL_YEAR_INVALID']);
    expect(GoalYear.tryCreate(2026, new Date('invalid')).errors).toEqual(['GOAL_YEAR_INVALID']);
  });

  test('create returns value when valid and throws when invalid', () => {
    expect(GoalYear.create(2026, NOW).value).toBe(2026);
    expect(() => GoalYear.create(2028, NOW)).toThrow();
  });
});

describe('ReadingGoal', () => {
  test('creates a valid reading goal and normalizes ids', () => {
    const result = ReadingGoal.tryCreate({
      id: GOAL_ID.toUpperCase(),
      accountId: ACCOUNT_ID.toUpperCase(),
      year: 2026,
      targetBooks: 24,
      createdAt: NOW,
      updatedAt: NOW,
    });

    expect(result.isOk).toBe(true);
    const goal = result.instance;
    expect(goal.id).toBe(GOAL_ID);
    expect(goal.accountId).toBe(ACCOUNT_ID);
    expect(goal.year).toBe(2026);
    expect(goal.targetBooks).toBe(24);
    expect(goal.createdAt).toEqual(NOW);
    expect(goal.updatedAt).toEqual(NOW);
  });

  test('allows stored historical years >= GOAL_YEAR_MIN without rejecting against now', () => {
    const oldGoal = ReadingGoal.tryCreate({
      accountId: ACCOUNT_ID,
      year: 2005,
      targetBooks: 12,
    });

    expect(oldGoal.isOk).toBe(true);
    expect(oldGoal.instance.year).toBe(2005);
  });

  test('rejects invalid targetBooks, invalid year < GOAL_YEAR_MIN, or missing/invalid accountId', () => {
    expect(
      ReadingGoal.tryCreate({
        accountId: ACCOUNT_ID,
        year: 2026,
        targetBooks: 0,
      }).errors,
    ).toEqual(['GOAL_TARGET_INVALID']);

    expect(
      ReadingGoal.tryCreate({
        accountId: ACCOUNT_ID,
        year: 1999,
        targetBooks: 10,
      }).errors,
    ).toEqual(['GOAL_YEAR_INVALID']);

    expect(
      ReadingGoal.tryCreate({
        accountId: 'not-a-uuid',
        year: 2026,
        targetBooks: 10,
      }).errors,
    ).toEqual(['INVALID_ID']);

    expect(
      ReadingGoal.tryCreate({
        accountId: '',
        year: 2026,
        targetBooks: 10,
      }).errors,
    ).toEqual(['INVALID_ID']);
  });

  test('changeTarget returns a new ReadingGoal with updated targetBooks and updatedAt', () => {
    const goal = ReadingGoal.create({
      id: GOAL_ID,
      accountId: ACCOUNT_ID,
      year: 2026,
      targetBooks: 12,
      createdAt: NOW,
      updatedAt: NOW,
    });
    const later = new Date('2026-12-08T10:00:00Z');

    const updated = goal.changeTarget(36, later);

    expect(updated.isOk).toBe(true);
    expect(updated.instance.id).toBe(GOAL_ID);
    expect(updated.instance.accountId).toBe(ACCOUNT_ID);
    expect(updated.instance.year).toBe(2026);
    expect(updated.instance.targetBooks).toBe(36);
    expect(updated.instance.createdAt).toEqual(NOW);
    expect(updated.instance.updatedAt).toEqual(later);
    expect(goal.targetBooks).toBe(12);
  });

  test('changeTarget fails with GOAL_TARGET_INVALID when targetBooks is invalid', () => {
    const goal = ReadingGoal.create({
      id: GOAL_ID,
      accountId: ACCOUNT_ID,
      year: 2026,
      targetBooks: 12,
      createdAt: NOW,
      updatedAt: NOW,
    });
    const later = new Date('2026-12-08T10:00:00Z');

    const updated = goal.changeTarget(1001, later);

    expect(updated.isFailure).toBe(true);
    expect(updated.errors).toEqual(['GOAL_TARGET_INVALID']);
  });
});
