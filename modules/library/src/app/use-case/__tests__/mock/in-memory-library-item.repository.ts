import { Result } from '@literaclubs/shared';
import { LibraryErrors, LibraryItem, type LibraryItemRepository } from '../../../../index';

export class InMemoryLibraryItemRepository implements LibraryItemRepository {
  readonly items = new Map<string, LibraryItem>();
  failOnCreate?: string;
  failOnSave?: string;
  failOnDelete?: string;

  only(): LibraryItem {
    if (this.items.size !== 1) {
      throw new Error(`Expected 1 library item, found ${this.items.size}`);
    }
    return [...this.items.values()][0]!;
  }

  all(): LibraryItem[] {
    return [...this.items.values()];
  }

  async findById(id: string): Promise<Result<LibraryItem | null>> {
    return Result.ok(this.items.get(id) ?? null);
  }

  async findByReadingId(readingId: string): Promise<Result<LibraryItem | null>> {
    const found = [...this.items.values()].find((item) => item.readingById(readingId) !== undefined);
    return Result.ok(found ?? null);
  }

  async findByAccountAndWork(accountId: string, workId: string): Promise<Result<LibraryItem | null>> {
    const found = [...this.items.values()].find((item) => item.accountId === accountId && item.workId === workId);
    return Result.ok(found ?? null);
  }

  async create(item: LibraryItem, _tx?: unknown): Promise<Result<void>> {
    if (this.failOnCreate) {
      return Result.fail(this.failOnCreate);
    }
    const duplicate = [...this.items.values()].some(
      (existing) => existing.accountId === item.accountId && existing.workId === item.workId,
    );
    if (duplicate) {
      return Result.fail(LibraryErrors.BOOK_ALREADY_IN_LIBRARY);
    }
    this.items.set(item.id, item);
    return Result.ok();
  }

  async save(item: LibraryItem, _tx?: unknown): Promise<Result<void>> {
    if (this.failOnSave) {
      return Result.fail(this.failOnSave);
    }
    this.items.set(item.id, item);
    return Result.ok();
  }

  async delete(id: string, _tx?: unknown): Promise<Result<void>> {
    if (this.failOnDelete) {
      return Result.fail(this.failOnDelete);
    }
    this.items.delete(id);
    return Result.ok();
  }
}
