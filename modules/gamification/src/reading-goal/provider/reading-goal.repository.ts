import type { Result } from '@literaclubs/shared';
import type { ReadingGoal } from '../model';

export interface ReadingGoalRepository {
  findByAccountAndYear(accountId: string, year: number): Promise<Result<ReadingGoal | null>>;
  /** Upserts the reading goal on the `(accountId, year)` pair. */
  save(goal: ReadingGoal): Promise<Result<void>>;
  deleteByAccountAndYear(accountId: string, year: number): Promise<Result<void>>;
}
