import { Result, ValueObject, ValueObjectConfig } from '@literaclubs/shared';
import { GOAL_YEAR_MIN } from '../../gamification.constant';
import { GamificationErrors } from '../../gamification.errors';

/** Calendar year for creating or updating a reading goal (`GOAL_YEAR_MIN`..UTC year of `now` + 1). */
export class GoalYear extends ValueObject<number, ValueObjectConfig> {
  private static readonly GOAL_YEAR_INVALID = GamificationErrors.GOAL_YEAR_INVALID;

  private constructor(value: number) {
    super(value);
  }

  static create(value: number, now: Date): GoalYear {
    const result = GoalYear.tryCreate(value, now);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(value: number, now: Date): Result<GoalYear> {
    if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
      return Result.fail(GoalYear.GOAL_YEAR_INVALID);
    }

    const maxYear = now.getUTCFullYear() + 1;
    const valid = typeof value === 'number' && Number.isInteger(value) && value >= GOAL_YEAR_MIN && value <= maxYear;
    return valid ? Result.ok(new GoalYear(value)) : Result.fail(GoalYear.GOAL_YEAR_INVALID);
  }
}
