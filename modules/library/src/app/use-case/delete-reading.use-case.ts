import { Result, UseCase } from '@literaclubs/shared';
import type { LibraryItem, LibraryItemRepository } from '../../library-item';
import type { LibraryChangeDTO } from '../dto';
import { LibraryCommandInput } from './library-command-input.service';

export interface DeleteReadingInput {
  accountId: string;
  readingId: string;
}

export type DeleteReadingOutput = LibraryChangeDTO;

/** Deletes a reading from a library book, moving the book to `to_read` if no readings or shelf remain. */
export class DeleteReading implements UseCase<DeleteReadingInput, DeleteReadingOutput> {
  constructor(
    private readonly items: LibraryItemRepository,
    private readonly clock: () => Date,
  ) {}

  async execute(input: DeleteReadingInput): Promise<Result<DeleteReadingOutput>> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.readingId);
    if (ids.isFailure) {
      return Result.fail(ids.errors!);
    }

    const owned = await LibraryCommandInput.loadOwnedByReadingId(
      this.items,
      ids.instance.targetId,
      ids.instance.accountId,
    );
    if (owned.isFailure) {
      return Result.fail(owned.errors!);
    }

    const deleted = this.applyDelete(owned.instance, ids.instance.targetId);
    if (deleted.isFailure) {
      return Result.fail(deleted.errors!);
    }

    const saved = await this.items.save(deleted.instance);
    if (saved.isFailure) {
      return Result.fail(saved.errors!);
    }

    return Result.ok(LibraryCommandInput.toChangeDTO(deleted.instance, null));
  }

  private applyDelete(book: LibraryItem, readingId: string): Result<LibraryItem> {
    return book.deleteReading(readingId, this.clock());
  }
}
