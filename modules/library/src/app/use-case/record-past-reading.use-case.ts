import { type DomainEventPublisher, Id, Result, UseCase } from '@literaclubs/shared';
import type { LibraryItem, LibraryItemRepository } from '../../library-item';
import type { LibraryChangeDTO } from '../dto';
import { LibraryCommandInput } from './library-command-input.service';
import { LibraryEvents } from './library-events.service';

export interface RecordPastReadingInput {
  accountId: string;
  bookId: string;
  startedOn?: string;
  finishedOn?: string;
}

export type RecordPastReadingOutput = LibraryChangeDTO;

/** Records a finished past reading on a library book without altering its shelf, and emits `library.reading_finished`. */
export class RecordPastReading implements UseCase<RecordPastReadingInput, RecordPastReadingOutput> {
  constructor(
    private readonly items: LibraryItemRepository,
    private readonly events: DomainEventPublisher,
    private readonly clock: () => Date,
  ) {}

  async execute(input: RecordPastReadingInput): Promise<Result<RecordPastReadingOutput>> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.bookId);
    if (ids.isFailure) {
      return Result.fail(ids.errors!);
    }

    const owned = await LibraryCommandInput.loadOwnedBook(this.items, ids.instance.targetId, ids.instance.accountId);
    if (owned.isFailure) {
      return Result.fail(owned.errors!);
    }

    const now = this.clock();
    const recorded = this.applyRecordPast(owned.instance, input.startedOn, input.finishedOn, now);
    if (recorded.isFailure) {
      return Result.fail(recorded.errors!);
    }

    const saved = await this.items.save(recorded.instance);
    if (saved.isFailure) {
      return Result.fail(saved.errors!);
    }

    await LibraryEvents.publishBestEffort(
      this.events,
      LibraryEvents.readingFinishedEvents(recorded.instance, owned.instance, now),
    );
    return Result.ok(LibraryCommandInput.toChangeDTO(recorded.instance, null));
  }

  private applyRecordPast(
    book: LibraryItem,
    startedOn: string | undefined,
    finishedOn: string | undefined,
    now: Date,
  ): Result<LibraryItem> {
    return book.recordPastReading({ readingId: Id.createUUID(), startedOn, finishedOn }, now);
  }
}
