import type { CountFinishedReadingsQuery } from '@literaclubs/library';
import { Result } from '@literaclubs/shared';

export class FakeCountFinishedReadingsQuery implements CountFinishedReadingsQuery {
  private value = 0;
  failWith?: string;
  calls: Array<{ accountId: string; year: number }> = [];

  answers(count: number): void {
    this.value = count;
  }

  async execute(accountId: string, year: number): Promise<Result<number>> {
    this.calls.push({ accountId, year });
    if (this.failWith) {
      return Result.fail(this.failWith);
    }
    return Result.ok(this.value);
  }
}
