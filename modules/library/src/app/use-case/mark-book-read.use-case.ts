import { type DomainEvent, type DomainEventPublisher, Id, Result, UseCase } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import type { LibraryItem, LibraryItemRepository, Transition } from '../../library-item';
import type { LibraryChangeDTO } from '../dto';
import { LibraryCommandInput } from './library-command-input.service';
import { LibraryEvents } from './library-events.service';

export interface MarkBookReadInput {
  accountId: string;
  bookId: string;
  finishedOn?: string;
}

export type MarkBookReadOutput = LibraryChangeDTO;

/** Records a finished reading directly from a shelf (or closed state) and publishes `library.reading_finished`. */
export class MarkBookRead implements UseCase<MarkBookReadInput, MarkBookReadOutput> {
  constructor(
    private readonly items: LibraryItemRepository,
    private readonly events: DomainEventPublisher,
    private readonly clock: () => Date,
  ) {}

  async execute(input: MarkBookReadInput): Promise<Result<MarkBookReadOutput>> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.bookId);
    if (ids.isFailure) {
      return Result.fail(ids.errors!);
    }

    const owned = await this.loadOwnedBook(ids.instance.targetId, ids.instance.accountId);
    if (owned.isFailure) {
      return Result.fail(owned.errors!);
    }

    const now = this.clock();
    const marked = this.applyMarkRead(owned.instance, input.finishedOn, now);
    if (marked.isFailure) {
      return Result.fail(marked.errors!);
    }

    const saved = await this.items.save(marked.instance.book);
    if (saved.isFailure) {
      return Result.fail(saved.errors!);
    }

    await this.publishEvents(LibraryEvents.readingFinishedEvents(marked.instance.book, owned.instance, now));
    return Result.ok(LibraryCommandInput.toChangeDTO(marked.instance.book, marked.instance.undo));
  }

  private async loadOwnedBook(bookId: string, accountId: string): Promise<Result<LibraryItem>> {
    const found = await this.items.findById(bookId);
    return LibraryCommandInput.ensureOwned(found, accountId, LibraryErrors.BOOK_NOT_FOUND);
  }

  private applyMarkRead(book: LibraryItem, finishedOn: string | undefined, now: Date): Transition {
    return book.markRead({ readingId: Id.createUUID(), finishedOn }, now);
  }

  private async publishEvents(events: readonly DomainEvent[]): Promise<void> {
    if (events.length === 0) {
      return;
    }
    try {
      await this.events.publishAll(events);
    } catch {
      // Publishing is best-effort after persistence and must never fail the command.
    }
  }
}
