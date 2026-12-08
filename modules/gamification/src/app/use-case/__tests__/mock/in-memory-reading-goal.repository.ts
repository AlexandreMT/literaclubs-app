import { Result } from '@literaclubs/shared';
import type { ReadingGoal, ReadingGoalRepository } from '../../../../index';

export class InMemoryReadingGoalRepository implements ReadingGoalRepository {
  readonly items = new Map<string, ReadingGoal>();
  failOnFind?: string;
  failOnSave?: string;
  failOnDelete?: string;
  findCalls: Array<{ accountId: string; year: number }> = [];
  deleteCalls: Array<{ accountId: string; year: number }> = [];

  private key(accountId: string, year: number): string {
    return `${accountId}:${year}`;
  }

  all(): ReadingGoal[] {
    return [...this.items.values()];
  }

  async findByAccountAndYear(accountId: string, year: number): Promise<Result<ReadingGoal | null>> {
    this.findCalls.push({ accountId, year });
    if (this.failOnFind) {
      return Result.fail(this.failOnFind);
    }
    return Result.ok(this.items.get(this.key(accountId, year)) ?? null);
  }

  async save(goal: ReadingGoal): Promise<Result<void>> {
    if (this.failOnSave) {
      return Result.fail(this.failOnSave);
    }
    this.items.set(this.key(goal.accountId, goal.year), goal);
    return Result.ok();
  }

  async deleteByAccountAndYear(accountId: string, year: number): Promise<Result<void>> {
    this.deleteCalls.push({ accountId, year });
    if (this.failOnDelete) {
      return Result.fail(this.failOnDelete);
    }
    this.items.delete(this.key(accountId, year));
    return Result.ok();
  }
}
