import { Result, TimeZone, UseCase } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import { type LibraryItem, type LibraryItemRepository, LibraryUndo } from '../../library-item';
import type { LibraryChangeDTO } from '../dto';
import { LibraryCommandInput } from './library-command-input.service';

export interface UndoLibraryChangeInput {
  accountId: string;
  bookId: string;
  undo: unknown;
  timeZone?: string;
}

export type UndoLibraryChangeOutput = LibraryChangeDTO;

interface ValidatedUndoInput {
  accountId: string;
  bookId: string;
  undo: LibraryUndo;
}

/** Applies a reversible `LibraryUndo` payload after rechecking ownership and aggregate invariants. */
export class UndoLibraryChange implements UseCase<UndoLibraryChangeInput, UndoLibraryChangeOutput> {
  constructor(
    private readonly items: LibraryItemRepository,
    private readonly clock: () => Date,
  ) {}

  async execute(input: UndoLibraryChangeInput): Promise<Result<UndoLibraryChangeOutput>> {
    const validated = this.validateInput(input);
    if (validated.isFailure) {
      return Result.fail(validated.errors!);
    }

    const owned = await this.loadOwnedBook(validated.instance.bookId, validated.instance.accountId);
    if (owned.isFailure) {
      return Result.fail(owned.errors!);
    }

    const restored = this.applyUndo(owned.instance, validated.instance.undo, input.timeZone);
    if (restored.isFailure) {
      return Result.fail(restored.errors!);
    }

    const saved = await this.items.save(restored.instance);
    if (saved.isFailure) {
      return Result.fail(saved.errors!);
    }

    return Result.ok(LibraryCommandInput.toChangeDTO(restored.instance, null));
  }

  private validateInput(input: UndoLibraryChangeInput): Result<ValidatedUndoInput> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.bookId);
    const undo = LibraryUndo.tryCreate(input.undo);
    const combined = Result.combine([ids, undo]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok({
      accountId: ids.instance.accountId,
      bookId: ids.instance.targetId,
      undo: undo.instance,
    });
  }

  private async loadOwnedBook(bookId: string, accountId: string): Promise<Result<LibraryItem>> {
    const found = await this.items.findById(bookId);
    return LibraryCommandInput.ensureOwned(found, accountId, LibraryErrors.BOOK_NOT_FOUND);
  }

  private applyUndo(book: LibraryItem, undo: LibraryUndo, timeZone?: string): Result<LibraryItem> {
    const now = this.clock();
    const localDate = TimeZone.resolveOrDefault(timeZone).localDateOf(now);
    return book.applyUndo(undo, now, localDate);
  }
}
