import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { GOAL_TARGET_MAX, GOAL_TARGET_MIN, GOAL_YEAR_MIN, GoalTarget, GoalYear } from '@literaclubs/gamification';
import { v } from '@/shared/components/form/validator';
import ptBR from '../../../../../messages/pt-BR.json';
import {
  READING_GOAL_TARGET_MAX,
  READING_GOAL_TARGET_MIN,
  READING_GOAL_YEAR_MIN,
  createReadingGoalSchema,
  parseGoalTarget,
  parseGoalYear,
  type ReadingGoalFormData,
} from '../../data/reading-goal.schema';

const FIXED_NOW = () => new Date('2026-12-08T12:00:00.000Z');

async function runResolver(values: Partial<ReadingGoalFormData>, now: () => Date = FIXED_NOW) {
  const schema = createReadingGoalSchema({ now });
  const resolver = v.resolver(schema);
  return resolver(
    {
      targetBooks: '24',
      year: '2026',
      ...values,
    },
    {},
    { shouldUseNativeValidation: false, fields: {} },
  );
}

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
});

afterEach(() => {
  document.documentElement.lang = '';
});

describe('reading-goal.schema constants and parsers', () => {
  test('mirrors domain limits without forcing client components to import runtime domain packages', () => {
    expect(READING_GOAL_TARGET_MIN).toBe(GOAL_TARGET_MIN);
    expect(READING_GOAL_TARGET_MAX).toBe(GOAL_TARGET_MAX);
    expect(READING_GOAL_YEAR_MIN).toBe(GOAL_YEAR_MIN);
  });

  test('parseGoalTarget accepts integers 1..1000 and rejects 0, negatives, decimals, and out-of-range values', () => {
    expect(parseGoalTarget('1')).toBe(1);
    expect(parseGoalTarget('  24 ')).toBe(24);
    expect(parseGoalTarget(String(GOAL_TARGET_MAX))).toBe(GOAL_TARGET_MAX);
    expect(parseGoalTarget('')).toBeUndefined();
    expect(parseGoalTarget('   ')).toBeUndefined();
    expect(parseGoalTarget('0')).toBeUndefined();
    expect(parseGoalTarget('-5')).toBeUndefined();
    expect(parseGoalTarget('2.5')).toBeUndefined();
    expect(parseGoalTarget('2,5')).toBeUndefined();
    expect(parseGoalTarget('abc')).toBeUndefined();
    expect(parseGoalTarget(String(GOAL_TARGET_MAX + 1))).toBeUndefined();
    expect(parseGoalTarget('100000')).toBeUndefined();
    expect(parseGoalTarget('99999999999999999999')).toBeUndefined();
  });

  test('parseGoalYear accepts 4-digit years from GOAL_YEAR_MIN onwards', () => {
    expect(parseGoalYear('2000')).toBe(2000);
    expect(parseGoalYear('2026')).toBe(2026);
    expect(parseGoalYear(' 2027 ')).toBe(2027);
    expect(parseGoalYear('1999')).toBeUndefined();
    expect(parseGoalYear('202')).toBeUndefined();
    expect(parseGoalYear('abc')).toBeUndefined();
  });
});

describe('createReadingGoalSchema', () => {
  test('validates targetBooks through GoalTarget.tryCreate and refuses invalid targets', async () => {
    const spy = vi.spyOn(GoalTarget, 'tryCreate');

    for (const bad of ['', '   ', '0', '-3', '2.5', '2,5', 'abc', '1001', '100000']) {
      const result = await runResolver({ targetBooks: bad });
      expect(result.errors.targetBooks?.message).toBe(ptBR.errors.GOAL_TARGET_INVALID);
    }

    const okMin = await runResolver({ targetBooks: '1' });
    expect(okMin.errors).toEqual({});
    expect(okMin.values).toMatchObject({ targetBooks: '1', year: '2026' });

    const okMax = await runResolver({ targetBooks: ' 1000 ' });
    expect(okMax.errors).toEqual({});
    expect(okMax.values).toMatchObject({ targetBooks: '1000', year: '2026' });
    expect(spy).toHaveBeenCalledWith(1);
    expect(spy).toHaveBeenCalledWith(1000);

    spy.mockRestore();
  });

  test('validates year through GoalYear.tryCreate allowing current and next UTC year', async () => {
    const spy = vi.spyOn(GoalYear, 'tryCreate');

    const okCurrent = await runResolver({ year: '2026' });
    expect(okCurrent.errors).toEqual({});

    const okNext = await runResolver({ year: '2027' });
    expect(okNext.errors).toEqual({});
    expect(okNext.values).toMatchObject({ targetBooks: '24', year: '2027' });

    for (const badYear of ['1999', '2028', 'abc', '']) {
      const invalid = await runResolver({ year: badYear });
      expect(invalid.errors.year?.message).toBeTruthy();
    }

    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
});
