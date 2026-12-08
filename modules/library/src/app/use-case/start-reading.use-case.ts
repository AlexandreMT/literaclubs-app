import type { EditionSummaryDTO, FindWorkEditionsQuery } from '@literaclubs/catalog';
import { Id, Result, UseCase } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import type { LibraryItem, LibraryItemRepository, Transition } from '../../library-item';
import type { LibraryChangeDTO } from '../dto';
import { LibraryCommandInput } from './library-command-input.service';

export interface StartReadingInput {
  accountId: string;
  bookId: string;
  startedOn: string;
  editionId?: string;
}

export type StartReadingOutput = LibraryChangeDTO;

interface ValidatedStartInput {
  accountId: string;
  bookId: string;
  editionId?: string;
}

interface ResolvedEdition {
  editionId?: string;
  totalPages?: number;
}

/** Starts a new reading on an existing library book using the chosen, preferred, or default edition. */
export class StartReading implements UseCase<StartReadingInput, StartReadingOutput> {
  constructor(
    private readonly items: LibraryItemRepository,
    private readonly editions: FindWorkEditionsQuery,
    private readonly clock: () => Date,
  ) {}

  async execute(input: StartReadingInput): Promise<Result<StartReadingOutput>> {
    const validated = this.validateInput(input);
    if (validated.isFailure) {
      return Result.fail(validated.errors!);
    }

    const owned = await this.loadOwnedBook(validated.instance.bookId, validated.instance.accountId);
    if (owned.isFailure) {
      return Result.fail(owned.errors!);
    }

    const now = this.clock();
    const startedOn = this.validateStartedOn(input.startedOn, now);
    if (startedOn.isFailure) {
      return Result.fail(startedOn.errors!);
    }

    const noOpen = this.ensureNoOpenReading(owned.instance);
    if (noOpen.isFailure) {
      return Result.fail(noOpen.errors!);
    }

    const edition = await this.resolveEdition(
      owned.instance.workId,
      validated.instance.editionId,
      owned.instance.preferredEditionId,
    );
    if (edition.isFailure) {
      return Result.fail(edition.errors!);
    }

    const started = this.applyStart(owned.instance, startedOn.instance, edition.instance, now);
    if (started.isFailure) {
      return Result.fail(started.errors!);
    }

    const saved = await this.items.save(started.instance.book);
    if (saved.isFailure) {
      return Result.fail(saved.errors!);
    }

    return Result.ok(LibraryCommandInput.toChangeDTO(started.instance.book, started.instance.undo));
  }

  private validateInput(input: StartReadingInput): Result<ValidatedStartInput> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.bookId);
    const editionId = LibraryCommandInput.optionalId(input.editionId);
    const startedOnPresent = this.ensureStartedOnPresent(input.startedOn);
    const combined = Result.combine([ids, editionId, startedOnPresent]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok({
      accountId: ids.instance.accountId,
      bookId: ids.instance.targetId,
      editionId: editionId.instance ?? undefined,
    });
  }

  private ensureStartedOnPresent(raw: unknown): Result<void> {
    if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) {
      return Result.fail(LibraryErrors.READING_START_REQUIRED);
    }
    return Result.ok();
  }

  private validateStartedOn(raw: string, now: Date): Result<string> {
    return LibraryCommandInput.validateReadingDate(raw, now);
  }

  private async loadOwnedBook(bookId: string, accountId: string): Promise<Result<LibraryItem>> {
    const found = await this.items.findById(bookId);
    return LibraryCommandInput.ensureOwned(found, accountId, LibraryErrors.BOOK_NOT_FOUND);
  }

  private ensureNoOpenReading(book: LibraryItem): Result<void> {
    if (book.openReading !== undefined) {
      return Result.fail(LibraryErrors.OPEN_READING_EXISTS);
    }
    return Result.ok();
  }

  private async resolveEdition(
    workId: string,
    requestedEditionId?: string,
    preferredEditionId?: string,
  ): Promise<Result<ResolvedEdition>> {
    const workEditions = await this.editions.execute(workId);
    if (workEditions.isFailure) {
      return Result.fail(workEditions.errors!);
    }
    if (workEditions.instance === null) {
      return Result.fail(LibraryErrors.WORK_NOT_FOUND);
    }

    return this.pickEdition(workEditions.instance, requestedEditionId, preferredEditionId);
  }

  private pickEdition(
    list: readonly EditionSummaryDTO[],
    requestedEditionId?: string,
    preferredEditionId?: string,
  ): Result<ResolvedEdition> {
    if (requestedEditionId !== undefined) {
      const requested = list.find((edition) => edition.editionId === requestedEditionId);
      if (requested === undefined) {
        return Result.fail(LibraryErrors.EDITION_NOT_OF_WORK);
      }
      return Result.ok({ editionId: requested.editionId, totalPages: requested.pageCount });
    }

    const preferred =
      preferredEditionId !== undefined ? list.find((edition) => edition.editionId === preferredEditionId) : undefined;
    const chosen = preferred ?? list.find((edition) => edition.isDefault) ?? list[0];
    return Result.ok({
      editionId: chosen?.editionId,
      totalPages: chosen?.pageCount,
    });
  }

  private applyStart(book: LibraryItem, startedOn: string, edition: ResolvedEdition, now: Date): Transition {
    return book.startReading(
      {
        readingId: Id.createUUID(),
        startedOn,
        editionId: edition.editionId,
        totalPages: edition.totalPages,
      },
      now,
    );
  }
}
