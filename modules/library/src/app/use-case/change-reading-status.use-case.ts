import { type DomainEvent, type DomainEventPublisher, Result, TimeZone, UseCase } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import { type LibraryItem, type LibraryItemRepository, ReadingStatus, type Transition } from '../../library-item';
import type { LibraryChangeDTO } from '../dto';
import { LibraryCommandInput } from './library-command-input.service';
import { LibraryEvents } from './library-events.service';

export interface ChangeReadingStatusInput {
  accountId: string;
  readingId: string;
  status: ReadingStatus;
  finishedOn?: string;
  timeZone?: string;
}

export type ChangeReadingStatusOutput = LibraryChangeDTO;

interface ValidatedStatusInput {
  accountId: string;
  readingId: string;
  status: ReadingStatus;
}

/** Transitions a reading between statuses (`reading`, `paused`, `abandoned`, `finished`) and emits completion events. */
export class ChangeReadingStatus implements UseCase<ChangeReadingStatusInput, ChangeReadingStatusOutput> {
  constructor(
    private readonly items: LibraryItemRepository,
    private readonly events: DomainEventPublisher,
    private readonly clock: () => Date,
  ) {}

  async execute(input: ChangeReadingStatusInput): Promise<Result<ChangeReadingStatusOutput>> {
    const validated = this.validateInput(input);
    if (validated.isFailure) {
      return Result.fail(validated.errors!);
    }

    const owned = await this.loadOwnedByReadingId(validated.instance.readingId, validated.instance.accountId);
    if (owned.isFailure) {
      return Result.fail(owned.errors!);
    }

    const now = this.clock();
    const localDate = TimeZone.resolveOrDefault(input.timeZone).localDateOf(now);
    const changed = this.applyStatusChange(
      owned.instance,
      validated.instance.readingId,
      validated.instance.status,
      input.finishedOn,
      now,
      localDate,
    );
    if (changed.isFailure) {
      return Result.fail(changed.errors!);
    }

    const saved = await this.items.save(changed.instance.book);
    if (saved.isFailure) {
      return Result.fail(saved.errors!);
    }

    await this.publishEvents(LibraryEvents.readingFinishedEvents(changed.instance.book, owned.instance, now));
    return Result.ok(LibraryCommandInput.toChangeDTO(changed.instance.book, changed.instance.undo));
  }

  private validateInput(input: ChangeReadingStatusInput): Result<ValidatedStatusInput> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.readingId);
    const status = LibraryCommandInput.parseEnum(ReadingStatus, input.status, LibraryErrors.READING_STATUS_INVALID);
    const combined = Result.combine([ids, status]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok({
      accountId: ids.instance.accountId,
      readingId: ids.instance.targetId,
      status: status.instance,
    });
  }

  private async loadOwnedByReadingId(readingId: string, accountId: string): Promise<Result<LibraryItem>> {
    const found = await this.items.findByReadingId(readingId);
    return LibraryCommandInput.ensureOwned(found, accountId, LibraryErrors.READING_NOT_FOUND);
  }

  private applyStatusChange(
    book: LibraryItem,
    readingId: string,
    status: ReadingStatus,
    finishedOn: string | undefined,
    now: Date,
    localDate: string,
  ): Transition {
    return book.changeStatus(readingId, { status, finishedOn }, now, localDate);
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
