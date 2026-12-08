import { Result, UseCase } from '@literaclubs/shared';
import { type LibraryItem, type LibraryItemRepository, ReadingNotes } from '../../library-item';
import { LibraryCommandInput } from './library-command-input.service';

export interface UpdateReadingNotesInput {
  accountId: string;
  readingId: string;
  notes: string | null;
}

interface ValidatedNotesInput {
  accountId: string;
  readingId: string;
  notes: string | null;
}

/** Sets, trims, or clears personal notes on a reading after verifying ownership. */
export class UpdateReadingNotes implements UseCase<UpdateReadingNotesInput, void> {
  constructor(
    private readonly items: LibraryItemRepository,
    private readonly clock: () => Date,
  ) {}

  async execute(input: UpdateReadingNotesInput): Promise<Result<void>> {
    const validated = this.validateInput(input);
    if (validated.isFailure) {
      return Result.fail(validated.errors!);
    }

    const owned = await LibraryCommandInput.loadOwnedByReadingId(
      this.items,
      validated.instance.readingId,
      validated.instance.accountId,
    );
    if (owned.isFailure) {
      return Result.fail(owned.errors!);
    }

    const updated = this.applyNotes(owned.instance, validated.instance.readingId, validated.instance.notes);
    if (updated.isFailure) {
      return Result.fail(updated.errors!);
    }

    return this.items.save(updated.instance);
  }

  private validateInput(input: UpdateReadingNotesInput): Result<ValidatedNotesInput> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.readingId);
    const notes = this.parseNotes(input.notes);
    const combined = Result.combine([ids, notes]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok({
      accountId: ids.instance.accountId,
      readingId: ids.instance.targetId,
      notes: notes.instance,
    });
  }

  private parseNotes(raw: string | null | undefined): Result<string | null> {
    if (raw === null || raw === undefined) {
      return Result.ok<string | null>(null);
    }
    const parsed = ReadingNotes.tryCreate(raw);
    if (parsed.isFailure) {
      return Result.fail(parsed.errors!);
    }
    return Result.ok<string | null>(parsed.instance.value === '' ? null : parsed.instance.value);
  }

  private applyNotes(book: LibraryItem, readingId: string, notes: string | null): Result<LibraryItem> {
    return book.updateNotes(readingId, notes, this.clock());
  }
}
