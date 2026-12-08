import { Result } from '@literaclubs/shared';
import type { FindLibraryShelvesQuery, LibraryShelvesRowsDTO } from '../../../../index';

export class FakeLibraryShelvesQuery implements FindLibraryShelvesQuery {
  rows?: LibraryShelvesRowsDTO;
  failWith?: string;
  calls: Array<{ accountId: string; year: number }> = [];

  async execute(accountId: string, year: number): Promise<Result<LibraryShelvesRowsDTO>> {
    this.calls.push({ accountId, year });
    if (this.failWith) {
      return Result.fail(this.failWith);
    }
    if (!this.rows) {
      throw new Error('FakeLibraryShelvesQuery.rows must be configured before execute');
    }
    return Result.ok(this.rows);
  }
}
