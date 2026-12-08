import { Result, UseCase } from '@literaclubs/shared';
import { GoalSettings, type GoalSettingsRepository } from '../../goal-settings';
import { GoalProgressSupport } from './goal-progress.service';

export interface SetGoalsEnabledInput {
  accountId: string;
  goalsEnabled: boolean;
}

/** Enables or disables personal reading goals for an account, initializing default settings when absent. */
export class SetGoalsEnabled implements UseCase<SetGoalsEnabledInput, void> {
  constructor(
    private readonly settings: GoalSettingsRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async execute(input: SetGoalsEnabledInput): Promise<Result<void>> {
    const accountId = GoalProgressSupport.requireId(input.accountId);
    if (accountId.isFailure) {
      return Result.fail(accountId.errors!);
    }

    const now = this.clock();
    const current = await this.loadOrCreateSettings(accountId.instance, now);
    if (current.isFailure) {
      return Result.fail(current.errors!);
    }

    const updated = current.instance.setGoalsEnabled(input.goalsEnabled, now);
    if (updated.isFailure) {
      return Result.fail(updated.errors!);
    }

    return this.settings.save(updated.instance);
  }

  private async loadOrCreateSettings(accountId: string, now: Date): Promise<Result<GoalSettings>> {
    const found = await this.settings.find(accountId);
    if (found.isFailure) {
      return Result.fail(found.errors!);
    }
    return Result.ok(found.instance ?? GoalSettings.defaultFor(accountId, now));
  }
}
