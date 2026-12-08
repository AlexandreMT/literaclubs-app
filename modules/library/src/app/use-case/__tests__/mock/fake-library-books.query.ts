import { Result } from '@literaclubs/shared';
import type { FindLibraryBooksFilter, FindLibraryBooksQuery, LibraryBooksRowsDTO } from '../../../../index';

export class FakeLibraryBooksQuery implements FindLibraryBooksQuery {
  rows?: LibraryBooksRowsDTO;
  failWith?: string;
  calls: FindLibraryBooksFilter[] = [];

  async execute(filter: FindLibraryBooksFilter): Promise<Result<LibraryBooksRowsDTO>> {
    this.calls.push({ ...filter });
    if (this.failWith) {
      return Result.fail(this.failWith);
    }
    if (!this.rows) {
      throw new Error('FakeLibraryBooksQuery.rows must be configured before execute');
    }
    return Result.ok(this.rows);
  }
}
