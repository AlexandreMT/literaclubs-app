import { Result, UseCase } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import type { LibraryItem, LibraryItemRepository } from '../../library-item';
import { LibraryCommandInput } from './library-command-input.service';

export interface RemoveBookFromLibraryInput {
  accountId: string;
  bookId: string;
}

/** Removes a book and its readings/quotes from a member's library. */
export class RemoveBookFromLibrary implements UseCase<RemoveBookFromLibraryInput, void> {
  constructor(private readonly items: LibraryItemRepository) {}

  async execute(input: RemoveBookFromLibraryInput): Promise<Result<void>> {
    const ids = this.validateIds(input);
    if (ids.isFailure) {
      return Result.fail(ids.errors!);
    }

    const owned = await this.loadOwnedBook(ids.instance.bookId, ids.instance.accountId);
    if (owned.isFailure) {
      return Result.fail(owned.errors!);
    }

    return this.items.delete(owned.instance.id);
  }

  private validateIds(input: RemoveBookFromLibraryInput): Result<{ accountId: string; bookId: string }> {
    const accountId = LibraryCommandInput.requireId(input.accountId);
    const bookId = LibraryCommandInput.requireId(input.bookId);
    const combined = Result.combine([accountId, bookId]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }
    return Result.ok({ accountId: accountId.instance, bookId: bookId.instance });
  }

  private async loadOwnedBook(bookId: string, accountId: string): Promise<Result<LibraryItem>> {
    const found = await this.items.findById(bookId);
    if (found.isFailure) {
      return Result.fail(found.errors!);
    }
    if (found.instance === null || found.instance.accountId !== accountId) {
      return Result.fail(LibraryErrors.BOOK_NOT_FOUND);
    }
    return Result.ok(found.instance);
  }
}
