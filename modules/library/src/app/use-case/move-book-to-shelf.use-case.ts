import { Result, UseCase } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import { type LibraryItem, type LibraryItemRepository, Shelf, type Transition } from '../../library-item';
import type { LibraryChangeDTO } from '../dto';
import { LibraryCommandInput } from './library-command-input.service';

export interface MoveBookToShelfInput {
  accountId: string;
  bookId: string;
  shelf: Shelf;
}

export type MoveBookToShelfOutput = LibraryChangeDTO;

interface ValidatedMoveInput {
  accountId: string;
  bookId: string;
  shelf: Shelf;
}

/** Moves a book without an open reading to `to_read` or `wishlist` and returns an undo payload. */
export class MoveBookToShelf implements UseCase<MoveBookToShelfInput, MoveBookToShelfOutput> {
  constructor(
    private readonly items: LibraryItemRepository,
    private readonly clock: () => Date,
  ) {}

  async execute(input: MoveBookToShelfInput): Promise<Result<MoveBookToShelfOutput>> {
    const validated = this.validateInput(input);
    if (validated.isFailure) {
      return Result.fail(validated.errors!);
    }

    const owned = await this.loadOwnedBook(validated.instance.bookId, validated.instance.accountId);
    if (owned.isFailure) {
      return Result.fail(owned.errors!);
    }

    const moved = this.applyMove(owned.instance, validated.instance.shelf);
    if (moved.isFailure) {
      return Result.fail(moved.errors!);
    }

    const saved = await this.items.save(moved.instance.book);
    if (saved.isFailure) {
      return Result.fail(saved.errors!);
    }

    return Result.ok(LibraryCommandInput.toChangeDTO(moved.instance.book, moved.instance.undo));
  }

  private validateInput(input: MoveBookToShelfInput): Result<ValidatedMoveInput> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.bookId);
    const shelf = LibraryCommandInput.parseEnum(Shelf, input.shelf, LibraryErrors.SHELF_INVALID);
    const combined = Result.combine([ids, shelf]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok({
      accountId: ids.instance.accountId,
      bookId: ids.instance.targetId,
      shelf: shelf.instance,
    });
  }

  private async loadOwnedBook(bookId: string, accountId: string): Promise<Result<LibraryItem>> {
    const found = await this.items.findById(bookId);
    return LibraryCommandInput.ensureOwned(found, accountId, LibraryErrors.BOOK_NOT_FOUND);
  }

  private applyMove(book: LibraryItem, shelf: Shelf): Transition {
    return book.moveToShelf(shelf, this.clock());
  }
}
