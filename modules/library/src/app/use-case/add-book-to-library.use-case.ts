import type { FindWorkEditionsQuery, FindWorkSummariesQuery } from '@literaclubs/catalog';
import { type DomainEvent, type DomainEventPublisher, Id, Result, UseCase } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import {
  LibraryItem,
  type LibraryItemRepository,
  type ProgressValue,
  Reading,
  ReadingStatus,
  Shelf,
  Visibility,
} from '../../library-item';
import type { AddBookChoice, LibraryChangeDTO } from '../dto';
import { LibraryCommandInput } from './library-command-input.service';
import { LibraryEvents } from './library-events.service';

export interface AddBookToLibraryInput {
  accountId: string;
  workId: string;
  editionId?: string;
  choice: AddBookChoice;
  startedOn?: string;
  finishedOn?: string;
  readMoreThanOnce?: boolean;
}

export type AddBookToLibraryOutput = LibraryChangeDTO;

interface ValidatedInput {
  accountId: string;
  workId: string;
  editionId?: string;
  choice: AddBookChoice;
  readMoreThanOnce: boolean;
}

interface ValidatedDates {
  startedOn?: string;
  finishedOn?: string;
}

interface ResolvedCatalog {
  preferredEditionId?: string;
  readingEditionId?: string;
  totalPages?: number;
}

const ADD_BOOK_CHOICES: readonly AddBookChoice[] = ['to_read', 'reading', 'read', 'wishlist'];
const PERCENT_COMPLETE = 100;

function parseChoice(raw: unknown): Result<AddBookChoice> {
  const match = ADD_BOOK_CHOICES.find((choice) => choice === raw);
  return match === undefined ? Result.fail(LibraryErrors.ADD_CHOICE_INVALID) : Result.ok(match);
}

function endProgressOf(totalPages?: number): ProgressValue {
  return totalPages !== undefined ? { kind: 'page', value: totalPages } : { kind: 'percent', value: PERCENT_COMPLETE };
}

/** Adds a catalog work to a member's library on a shelf or with an initial reading state. */
export class AddBookToLibrary implements UseCase<AddBookToLibraryInput, AddBookToLibraryOutput> {
  constructor(
    private readonly items: LibraryItemRepository,
    private readonly works: FindWorkSummariesQuery,
    private readonly editions: FindWorkEditionsQuery,
    private readonly events: DomainEventPublisher,
    private readonly clock: () => Date,
  ) {}

  async execute(input: AddBookToLibraryInput): Promise<Result<AddBookToLibraryOutput>> {
    const validated = this.validateInput(input);
    if (validated.isFailure) {
      return Result.fail(validated.errors!);
    }

    const notInLibrary = await this.ensureNotInLibrary(validated.instance.accountId, validated.instance.workId);
    if (notInLibrary.isFailure) {
      return Result.fail(notInLibrary.errors!);
    }

    const now = this.clock();
    const dates = this.validateDates(validated.instance.choice, input, now);
    if (dates.isFailure) {
      return Result.fail(dates.errors!);
    }

    const catalog = await this.resolveCatalog(validated.instance.workId, validated.instance.editionId);
    if (catalog.isFailure) {
      return Result.fail(catalog.errors!);
    }

    const item = this.buildItem(validated.instance, dates.instance, catalog.instance, now);
    if (item.isFailure) {
      return Result.fail(item.errors!);
    }

    const created = await this.items.create(item.instance);
    if (created.isFailure) {
      return Result.fail(created.errors!);
    }

    await this.publishEvents(LibraryEvents.readingFinishedEvents(item.instance, null, now));
    return Result.ok({
      bookId: item.instance.id,
      displayedShelf: item.instance.displayedShelf,
      undo: null,
    });
  }

  private validateInput(input: AddBookToLibraryInput): Result<ValidatedInput> {
    const accountId = LibraryCommandInput.requireId(input.accountId);
    const workId = LibraryCommandInput.requireId(input.workId);
    const editionId = LibraryCommandInput.optionalId(input.editionId);
    const choice = parseChoice(input.choice);
    const combined = Result.combine([accountId, workId, editionId, choice]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok({
      accountId: accountId.instance,
      workId: workId.instance,
      editionId: editionId.instance ?? undefined,
      choice: choice.instance,
      readMoreThanOnce: Boolean(input.readMoreThanOnce),
    });
  }

  private async ensureNotInLibrary(accountId: string, workId: string): Promise<Result<void>> {
    const existing = await this.items.findByAccountAndWork(accountId, workId);
    if (existing.isFailure) {
      return Result.fail(existing.errors!);
    }
    if (existing.instance !== null) {
      return Result.fail(LibraryErrors.BOOK_ALREADY_IN_LIBRARY);
    }
    return Result.ok();
  }

  private validateDates(choice: AddBookChoice, input: AddBookToLibraryInput, now: Date): Result<ValidatedDates> {
    if (choice === 'reading') {
      if (input.startedOn === undefined) {
        return Result.fail(LibraryErrors.READING_START_REQUIRED);
      }
      const startedOn = LibraryCommandInput.validateReadingDate(input.startedOn, now);
      return startedOn.isFailure ? startedOn.withFail : Result.ok({ startedOn: startedOn.instance });
    }

    if (choice === 'read' && input.finishedOn !== undefined) {
      const finishedOn = LibraryCommandInput.validateReadingDate(input.finishedOn, now);
      return finishedOn.isFailure ? finishedOn.withFail : Result.ok({ finishedOn: finishedOn.instance });
    }

    return Result.ok({});
  }

  private async resolveCatalog(workId: string, editionId?: string): Promise<Result<ResolvedCatalog>> {
    const summaries = await this.works.execute([workId]);
    if (summaries.isFailure) {
      return Result.fail(summaries.errors!);
    }
    const work = summaries.instance.find((item) => item.workId === workId);
    if (work === undefined) {
      return Result.fail(LibraryErrors.WORK_NOT_FOUND);
    }

    if (editionId === undefined) {
      return Result.ok({
        preferredEditionId: undefined,
        readingEditionId: work.defaultEdition?.editionId,
        totalPages: work.defaultEdition?.pageCount,
      });
    }

    const workEditions = await this.editions.execute(workId);
    if (workEditions.isFailure) {
      return Result.fail(workEditions.errors!);
    }
    if (workEditions.instance === null) {
      return Result.fail(LibraryErrors.WORK_NOT_FOUND);
    }

    const edition = workEditions.instance.find((item) => item.editionId === editionId);
    if (edition === undefined) {
      return Result.fail(LibraryErrors.EDITION_NOT_OF_WORK);
    }

    return Result.ok({
      preferredEditionId: edition.editionId,
      readingEditionId: edition.editionId,
      totalPages: edition.pageCount,
    });
  }

  private buildItem(
    input: ValidatedInput,
    dates: ValidatedDates,
    catalog: ResolvedCatalog,
    now: Date,
  ): Result<LibraryItem> {
    const readings = this.buildReadings(input, dates, catalog, now);
    if (readings.isFailure) {
      return readings.withFail;
    }

    const shelf = input.choice === 'to_read' ? Shelf.TO_READ : input.choice === 'wishlist' ? Shelf.WISHLIST : undefined;

    return LibraryItem.tryCreate({
      id: Id.createUUID(),
      accountId: input.accountId,
      workId: input.workId,
      shelf,
      preferredEditionId: catalog.preferredEditionId,
      readings: [...readings.instance],
      createdAt: now,
      updatedAt: now,
    });
  }

  private buildReadings(
    input: ValidatedInput,
    dates: ValidatedDates,
    catalog: ResolvedCatalog,
    now: Date,
  ): Result<readonly Reading[]> {
    if (input.choice === 'to_read' || input.choice === 'wishlist') {
      return Result.ok([]);
    }

    if (input.choice === 'reading') {
      const reading = Reading.tryCreate({
        id: Id.createUUID(),
        status: ReadingStatus.READING,
        editionId: catalog.readingEditionId,
        totalPages: catalog.totalPages,
        startedOn: dates.startedOn,
        ratingVisibility: Visibility.PRIVATE,
        createdAt: now,
        updatedAt: now,
        statusChangedAt: now,
      });
      return reading.isFailure ? reading.withFail : Result.ok([reading.instance]);
    }

    const progress = endProgressOf(catalog.totalPages);
    const latest = this.buildFinishedReading(catalog, dates.finishedOn, progress, now);
    if (!input.readMoreThanOnce) {
      return latest.isFailure ? latest.withFail : Result.ok([latest.instance]);
    }

    // Offset by 1 ms so two undated finished readings stay deterministically ordered.
    const earlier = new Date(now.getTime() - 1);
    const prior = this.buildFinishedReading(catalog, undefined, progress, earlier);
    return Result.combine([prior, latest]);
  }

  private buildFinishedReading(
    catalog: ResolvedCatalog,
    finishedOn: string | undefined,
    progress: ProgressValue,
    at: Date,
  ): Result<Reading> {
    return Reading.tryCreate({
      id: Id.createUUID(),
      status: ReadingStatus.FINISHED,
      editionId: catalog.readingEditionId,
      totalPages: catalog.totalPages,
      finishedOn,
      progress,
      ratingVisibility: Visibility.PRIVATE,
      createdAt: at,
      updatedAt: at,
      statusChangedAt: at,
    });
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
