import type { Result } from '@literaclubs/shared';
import type { LibraryItem } from '../model';

export interface LibraryItemRepository {
  findById(id: string): Promise<Result<LibraryItem | null>>;
  findByReadingId(readingId: string): Promise<Result<LibraryItem | null>>;
  findByAccountAndWork(accountId: string, workId: string): Promise<Result<LibraryItem | null>>;
  /** Fails with `BOOK_ALREADY_IN_LIBRARY` on the `(accountId, workId)` unique constraint. */
  create(item: LibraryItem, tx?: unknown): Promise<Result<void>>;
  /** Writes the book and makes its readings equal to `item.readings`; fails `OPEN_READING_EXISTS` on the partial index. */
  save(item: LibraryItem, tx?: unknown): Promise<Result<void>>;
  delete(id: string, tx?: unknown): Promise<Result<void>>;
}
