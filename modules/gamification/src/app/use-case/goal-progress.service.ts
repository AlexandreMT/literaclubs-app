import type { CountFinishedReadingsQuery } from '@literaclubs/library';
import { Id, Result } from '@literaclubs/shared';
import type { GoalSettingsRepository } from '../../goal-settings';
import { GoalYear } from '../../reading-goal';
import type { ReadingGoalProgressDTO } from '../dto';

/** Shared input validation and progress-projection helpers for reading-goal use cases. */
export class GoalProgressSupport {
  static requireId(raw: string): Result<string> {
    if (typeof raw !== 'string' || raw.trim() === '') {
      return Result.fail('INVALID_ID');
    }
    const parsed = Id.tryCreate(raw);
    return parsed.isFailure ? parsed.withFail : Result.ok(parsed.instance.value);
  }

  static requireAccountAndYear(
    accountId: string,
    year: number,
    now: Date,
  ): Result<{ accountId: string; year: number }> {
    const parsedAccountId = GoalProgressSupport.requireId(accountId);
    const parsedYear = GoalYear.tryCreate(year, now);
    const combined = Result.combine([parsedAccountId, parsedYear]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }
    return Result.ok({ accountId: parsedAccountId.instance, year: parsedYear.instance.value });
  }

  static async isGoalsEnabled(settingsRepo: GoalSettingsRepository, accountId: string): Promise<Result<boolean>> {
    const found = await settingsRepo.find(accountId);
    if (found.isFailure) {
      return Result.fail(found.errors!);
    }
    return Result.ok(found.instance?.goalsEnabled ?? true);
  }

  static async readFinishedCount(
    countQuery: CountFinishedReadingsQuery,
    accountId: string,
    year: number,
  ): Promise<Result<number>> {
    return countQuery.execute(accountId, year);
  }

  static toProgressDTO(
    year: number,
    enabled: boolean,
    finished: number,
    target?: number | null,
  ): ReadingGoalProgressDTO {
    if (!enabled || target === undefined || target === null) {
      return { year, enabled, finished, reached: false };
    }
    return {
      year,
      enabled: true,
      target,
      finished,
      reached: finished >= target,
    };
  }
}
