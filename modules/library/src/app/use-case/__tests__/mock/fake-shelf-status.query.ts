import { Result } from '@literaclubs/shared';
import type { FindShelfStatusQuery, ShelfStatusDTO } from '../../../../index';

export class FakeShelfStatusQuery implements FindShelfStatusQuery {
  status: ShelfStatusDTO | null = null;
  failWith?: string;
  calls: Array<{ accountId: string; workId: string }> = [];

  async execute(accountId: string, workId: string): Promise<Result<ShelfStatusDTO | null>> {
    this.calls.push({ accountId, workId });
    return this.failWith ? Result.fail(this.failWith) : Result.ok(this.status);
  }
}
