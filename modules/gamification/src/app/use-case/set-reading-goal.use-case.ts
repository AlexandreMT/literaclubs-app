import type { CountFinishedReadingsQuery } from '@literaclubs/library';
import { Id, Result, UseCase } from '@literaclubs/shared';
import type { GoalSettingsRepository } from '../../goal-settings';
import { GoalTarget, GoalYear, ReadingGoal, type ReadingGoalRepository } from '../../reading-goal';
import type { ReadingGoalProgressDTO } from '../dto';
import { GoalProgressSupport } from './goal-progress.service';

export interface SetReadingGoalInput {
  accountId: string;
  year: number;
  targetBooks: number;
}

export type SetReadingGoalOutput = ReadingGoalProgressDTO;

interface ValidatedSetGoalInput {
  accountId: string;
  year: number;
  targetBooks: number;
}

/** Creates or replaces a reader's yearly book-count goal and returns current progress for that year. */
export class SetReadingGoal implements UseCase<SetReadingGoalInput, SetReadingGoalOutput> {
  constructor(
    private readonly goals: ReadingGoalRepository,
    private readonly settings: GoalSettingsRepository,
    private readonly countFinishedReadings: CountFinishedReadingsQuery,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async execute(input: SetReadingGoalInput): Promise<Result<SetReadingGoalOutput>> {
    const now = this.clock();
    const validated = this.validateInput(input, now);
    if (validated.isFailure) {
      return Result.fail(validated.errors!);
    }

    const existing = await this.goals.findByAccountAndYear(validated.instance.accountId, validated.instance.year);
    if (existing.isFailure) {
      return Result.fail(existing.errors!);
    }

    const nextGoal = this.buildOrUpdateGoal(existing.instance, validated.instance, now);
    if (nextGoal.isFailure) {
      return Result.fail(nextGoal.errors!);
    }

    const saved = await this.goals.save(nextGoal.instance);
    if (saved.isFailure) {
      return Result.fail(saved.errors!);
    }

    return this.buildProgress(validated.instance.accountId, validated.instance.year, nextGoal.instance.targetBooks);
  }

  private validateInput(input: SetReadingGoalInput, now: Date): Result<ValidatedSetGoalInput> {
    const accountId = GoalProgressSupport.requireId(input.accountId);
    const year = GoalYear.tryCreate(input.year, now);
    const targetBooks = GoalTarget.tryCreate(input.targetBooks);
    const combined = Result.combine([accountId, year, targetBooks]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok({
      accountId: accountId.instance,
      year: year.instance.value,
      targetBooks: targetBooks.instance.value,
    });
  }

  private buildOrUpdateGoal(
    existing: ReadingGoal | null,
    input: ValidatedSetGoalInput,
    now: Date,
  ): Result<ReadingGoal> {
    if (existing !== null) {
      return existing.changeTarget(input.targetBooks, now);
    }
    return ReadingGoal.tryCreate({
      id: Id.createUUID(),
      accountId: input.accountId,
      year: input.year,
      targetBooks: input.targetBooks,
      createdAt: now,
      updatedAt: now,
    });
  }

  private async buildProgress(
    accountId: string,
    year: number,
    targetBooks: number,
  ): Promise<Result<SetReadingGoalOutput>> {
    const enabled = await GoalProgressSupport.isGoalsEnabled(this.settings, accountId);
    if (enabled.isFailure) {
      return Result.fail(enabled.errors!);
    }

    const finished = await GoalProgressSupport.readFinishedCount(this.countFinishedReadings, accountId, year);
    if (finished.isFailure) {
      return Result.fail(finished.errors!);
    }

    return Result.ok(GoalProgressSupport.toProgressDTO(year, enabled.instance, finished.instance, targetBooks));
  }
}
