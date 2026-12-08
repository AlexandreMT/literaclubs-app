import { Result, ValueObject, ValueObjectConfig } from '@literaclubs/shared';
import { GOAL_TARGET_MAX, GOAL_TARGET_MIN } from '../../gamification.constant';
import { GamificationErrors } from '../../gamification.errors';

/** Number of books targeted for a reading goal (`GOAL_TARGET_MIN`..`GOAL_TARGET_MAX`). */
export class GoalTarget extends ValueObject<number, ValueObjectConfig> {
  private static readonly GOAL_TARGET_INVALID = GamificationErrors.GOAL_TARGET_INVALID;

  private constructor(value: number) {
    super(value);
  }

  static create(value: number): GoalTarget {
    const result = GoalTarget.tryCreate(value);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(value: number): Result<GoalTarget> {
    const valid =
      typeof value === 'number' && Number.isInteger(value) && value >= GOAL_TARGET_MIN && value <= GOAL_TARGET_MAX;
    return valid ? Result.ok(new GoalTarget(value)) : Result.fail(GoalTarget.GOAL_TARGET_INVALID);
  }
}
