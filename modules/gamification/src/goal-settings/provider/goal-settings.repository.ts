import type { Result } from '@literaclubs/shared';
import type { GoalSettings } from '../model';

export interface GoalSettingsRepository {
  find(accountId: string): Promise<Result<GoalSettings | null>>;
  save(settings: GoalSettings): Promise<Result<void>>;
}
