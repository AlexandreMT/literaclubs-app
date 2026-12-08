import { Result } from '@literaclubs/shared';
import type { BookPageData, FindBookPageQuery } from '../../../../index';

export class FakeBookPageQuery implements FindBookPageQuery {
  readonly books = new Map<string, BookPageData>();
  failWith?: string;
  calls: Array<{ accountId: string; bookId: string }> = [];

  add(data: BookPageData): void {
    this.books.set(data.item.id, data);
  }

  async execute(accountId: string, bookId: string): Promise<Result<BookPageData | null>> {
    this.calls.push({ accountId, bookId });
    if (this.failWith) {
      return Result.fail(this.failWith);
    }
    const found = this.books.get(bookId) ?? null;
    if (found === null || found.item.accountId !== accountId) {
      return Result.ok(null);
    }
    return Result.ok(found);
  }
}
