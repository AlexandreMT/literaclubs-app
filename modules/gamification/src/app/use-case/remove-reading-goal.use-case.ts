import { Result, UseCase } from '@literaclubs/shared';
import type { ReadingGoalRepository } from '../../reading-goal';
import { GoalProgressSupport } from './goal-progress.service';

export interface RemoveReadingGoalInput {
  accountId: string;
  year: number;
}

/** Removes a reader's yearly reading goal for a given calendar year if one exists. */
export class RemoveReadingGoal implements UseCase<RemoveReadingGoalInput, void> {
  constructor(
    private readonly goals: ReadingGoalRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async execute(input: RemoveReadingGoalInput): Promise<Result<void>> {
    const validated = this.validateInput(input);
    if (validated.isFailure) {
      return Result.fail(validated.errors!);
    }

    return this.goals.deleteByAccountAndYear(validated.instance.accountId, validated.instance.year);
  }

  private validateInput(input: RemoveReadingGoalInput): Result<{ accountId: string; year: number }> {
    return GoalProgressSupport.requireAccountAndYear(input.accountId, input.year, this.clock());
  }
}
