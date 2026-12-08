import { Result } from '@literaclubs/shared';
import type { GoalSettings, GoalSettingsRepository } from '../../../../index';

export class InMemoryGoalSettingsRepository implements GoalSettingsRepository {
  readonly items = new Map<string, GoalSettings>();
  failOnFind?: string;
  failOnSave?: string;
  findCalls: string[] = [];

  async find(accountId: string): Promise<Result<GoalSettings | null>> {
    this.findCalls.push(accountId);
    if (this.failOnFind) {
      return Result.fail(this.failOnFind);
    }
    return Result.ok(this.items.get(accountId) ?? null);
  }

  async save(settings: GoalSettings): Promise<Result<void>> {
    if (this.failOnSave) {
      return Result.fail(this.failOnSave);
    }
    this.items.set(settings.accountId, settings);
    return Result.ok();
  }
}
