import {
  GOAL_TARGET_MAX,
  GOAL_TARGET_MIN,
  GOAL_YEAR_MIN,
  GamificationErrors,
  GoalTarget,
  GoalYear,
} from '@literaclubs/gamification';
import { Result } from '@literaclubs/shared';
import { v } from '@/shared/components/form/validator';
import { getMessage } from '@/shared/i18n';

/** Goal limits mirrored from `@literaclubs/gamification` so client components avoid runtime domain imports. */
export const READING_GOAL_TARGET_MIN = GOAL_TARGET_MIN;
export const READING_GOAL_TARGET_MAX = GOAL_TARGET_MAX;
export const READING_GOAL_YEAR_MIN = GOAL_YEAR_MIN;

/** Parses an integer goal target (1..GOAL_TARGET_MAX), returning `undefined` for empty or invalid values. */
export function parseGoalTarget(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === '' || !/^\d+$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return GoalTarget.tryCreate(parsed).isOk ? parsed : undefined;
}

/** Parses a 4-digit calendar year from `GOAL_YEAR_MIN` onwards, returning `undefined` for invalid values. */
export function parseGoalYear(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === '' || !/^\d{4}$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= GOAL_YEAR_MIN ? parsed : undefined;
}

const GoalTargetField = {
  tryCreate(raw: string): Result<{ value: string }> {
    if (typeof raw !== 'string') return Result.fail(GamificationErrors.GOAL_TARGET_INVALID);
    const parsed = parseGoalTarget(raw);
    if (parsed === undefined) {
      return Result.fail(GamificationErrors.GOAL_TARGET_INVALID);
    }
    return Result.ok({ value: String(parsed) });
  },
};

function makeGoalYearField(now: () => Date) {
  return {
    tryCreate(raw: string): Result<{ value: string }> {
      if (typeof raw !== 'string') return Result.fail(GamificationErrors.GOAL_YEAR_INVALID);
      const parsed = parseGoalYear(raw);
      if (parsed === undefined) return Result.fail(GamificationErrors.GOAL_YEAR_INVALID);
      const validated = GoalYear.tryCreate(parsed, now());
      if (validated.isFailure) return Result.fail(validated.errors!);
      return Result.ok({ value: String(validated.instance.value) });
    },
  };
}

/** Builds the `v`-powered form schema for creating or updating a yearly reading goal. */
export function createReadingGoalSchema(options?: { now?: () => Date }) {
  const clock = options?.now ?? (() => new Date());
  const GoalYearField = makeGoalYearField(clock);

  return v
    .defineObject({
      targetBooks: { vo: GoalTargetField, optional: true },
      year: GoalYearField,
    })
    .refine((data) => Boolean(data.targetBooks), {
      field: 'targetBooks',
      message: getMessage(GamificationErrors.GOAL_TARGET_INVALID),
    });
}

export type ReadingGoalFormData = v.infer<ReturnType<typeof createReadingGoalSchema>>;
