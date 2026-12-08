import type { CountFinishedReadingsQuery } from '@literaclubs/library';
import { Result, UseCase } from '@literaclubs/shared';
import type { GoalSettingsRepository } from '../../goal-settings';
import type { ReadingGoalRepository } from '../../reading-goal';
import type { ReadingGoalProgressDTO } from '../dto';
import { GoalProgressSupport } from './goal-progress.service';

export interface GetReadingGoalProgressInput {
  accountId: string;
  year: number;
}

export type GetReadingGoalProgressOutput = ReadingGoalProgressDTO;

/** Reads yearly reading goal progress by joining goal settings, stored goal target, and finished readings count. */
export class GetReadingGoalProgress implements UseCase<GetReadingGoalProgressInput, GetReadingGoalProgressOutput> {
  constructor(
    private readonly goals: ReadingGoalRepository,
    private readonly settings: GoalSettingsRepository,
    private readonly countFinishedReadings: CountFinishedReadingsQuery,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async execute(input: GetReadingGoalProgressInput): Promise<Result<GetReadingGoalProgressOutput>> {
    const validated = this.validateInput(input);
    if (validated.isFailure) {
      return Result.fail(validated.errors!);
    }

    const enabled = await GoalProgressSupport.isGoalsEnabled(this.settings, validated.instance.accountId);
    if (enabled.isFailure) {
      return Result.fail(enabled.errors!);
    }

    const finished = await GoalProgressSupport.readFinishedCount(
      this.countFinishedReadings,
      validated.instance.accountId,
      validated.instance.year,
    );
    if (finished.isFailure) {
      return Result.fail(finished.errors!);
    }

    const target = await this.loadTargetIfEnabled(
      enabled.instance,
      validated.instance.accountId,
      validated.instance.year,
    );
    if (target.isFailure) {
      return Result.fail(target.errors!);
    }

    return Result.ok(
      GoalProgressSupport.toProgressDTO(validated.instance.year, enabled.instance, finished.instance, target.instance),
    );
  }

  private validateInput(input: GetReadingGoalProgressInput): Result<{ accountId: string; year: number }> {
    return GoalProgressSupport.requireAccountAndYear(input.accountId, input.year, this.clock());
  }

  private async loadTargetIfEnabled(enabled: boolean, accountId: string, year: number): Promise<Result<number | null>> {
    if (!enabled) {
      return Result.ok<number | null>(null);
    }

    const goal = await this.goals.findByAccountAndYear(accountId, year);
    if (goal.isFailure) {
      return Result.fail(goal.errors!);
    }
    return Result.ok<number | null>(goal.instance?.targetBooks ?? null);
  }
}
