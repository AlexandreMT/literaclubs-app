import type { FindWorkEditionsQuery } from '@literaclubs/catalog';
import { Result, TimeZone, UseCase } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import {
  type LibraryItem,
  type LibraryItemRepository,
  type ProgressValue,
  ReadingProgress,
  TotalPages,
} from '../../library-item';
import type { LibraryChangeDTO } from '../dto';
import { LibraryCommandInput } from './library-command-input.service';

export interface UpdateReadingInput {
  accountId: string;
  readingId: string;
  editionId?: string | null;
  totalPages?: number | null;
  startedOn?: string | null;
  finishedOn?: string | null;
  progress?: ProgressValue | null;
  timeZone?: string;
}

export type UpdateReadingOutput = LibraryChangeDTO;

interface ValidatedUpdateInput {
  accountId: string;
  readingId: string;
  editionId: string | null | undefined;
  totalPages: number | null | undefined;
  startedOn: string | null | undefined;
  finishedOn: string | null | undefined;
  progress: ProgressValue | null | undefined;
}

interface ResolvedTotalPages {
  value: number | null | undefined;
}

/** Edits a reading's edition, total pages, dates, or progress and promotes a chosen edition to preferred. */
export class UpdateReading implements UseCase<UpdateReadingInput, UpdateReadingOutput> {
  constructor(
    private readonly items: LibraryItemRepository,
    private readonly editions: FindWorkEditionsQuery,
    private readonly clock: () => Date,
  ) {}

  async execute(input: UpdateReadingInput): Promise<Result<UpdateReadingOutput>> {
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

    const totalPages = await this.resolveTotalPages(
      owned.instance.workId,
      validated.instance.editionId,
      validated.instance.totalPages,
    );
    if (totalPages.isFailure) {
      return Result.fail(totalPages.errors!);
    }

    const edited = this.applyEdit(owned.instance, validated.instance, totalPages.instance.value, input.timeZone);
    if (edited.isFailure) {
      return Result.fail(edited.errors!);
    }

    const saved = await this.items.save(edited.instance);
    if (saved.isFailure) {
      return Result.fail(saved.errors!);
    }

    return Result.ok(LibraryCommandInput.toChangeDTO(edited.instance, null));
  }

  private validateInput(input: UpdateReadingInput): Result<ValidatedUpdateInput> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.readingId);
    const editionId = this.parsePatchedEditionId(input.editionId);
    const totalPages = this.parsePatchedTotalPages(input.totalPages);
    const progress = this.parsePatchedProgress(input.progress);
    const combined = Result.combine([ids, editionId, totalPages, progress]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok({
      accountId: ids.instance.accountId,
      readingId: ids.instance.targetId,
      editionId: input.editionId === undefined ? undefined : editionId.instance,
      totalPages: input.totalPages === undefined ? undefined : totalPages.instance,
      startedOn: input.startedOn,
      finishedOn: input.finishedOn,
      progress: input.progress === undefined ? undefined : progress.instance,
    });
  }

  private parsePatchedEditionId(raw: string | null | undefined): Result<string | null> {
    if (raw === undefined || raw === null) {
      return Result.ok<string | null>(null);
    }
    return LibraryCommandInput.requireId(raw);
  }

  private parsePatchedTotalPages(raw: number | null | undefined): Result<number | null> {
    if (raw === undefined || raw === null) {
      return Result.ok<number | null>(null);
    }
    const parsed = TotalPages.tryCreate(raw);
    return parsed.isFailure ? parsed.withFail : Result.ok<number | null>(parsed.instance.value);
  }

  private parsePatchedProgress(raw: ProgressValue | null | undefined): Result<ProgressValue | null> {
    if (raw === undefined || raw === null) {
      return Result.ok<ProgressValue | null>(null);
    }
    const parsed = ReadingProgress.tryCreate(raw);
    return parsed.isFailure ? parsed.withFail : Result.ok<ProgressValue | null>(parsed.instance.value);
  }

  private async resolveTotalPages(
    workId: string,
    editionId: string | null | undefined,
    requestedTotalPages: number | null | undefined,
  ): Promise<Result<ResolvedTotalPages>> {
    if (editionId === undefined || editionId === null) {
      return Result.ok({ value: requestedTotalPages });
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
      value: requestedTotalPages === undefined ? (edition.pageCount ?? null) : requestedTotalPages,
    });
  }

  private applyEdit(
    book: LibraryItem,
    patch: ValidatedUpdateInput,
    totalPages: number | null | undefined,
    timeZone?: string,
  ): Result<LibraryItem> {
    const now = this.clock();
    const localDate = TimeZone.resolveOrDefault(timeZone).localDateOf(now);
    return book.editReading(
      patch.readingId,
      {
        editionId: patch.editionId,
        totalPages,
        startedOn: patch.startedOn,
        finishedOn: patch.finishedOn,
        progress: patch.progress,
      },
      now,
      localDate,
    );
  }
}
