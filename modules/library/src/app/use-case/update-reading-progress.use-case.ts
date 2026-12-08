import { Result, TimeZone, UseCase } from '@literaclubs/shared';
import { type LibraryItem, type LibraryItemRepository, type ProgressValue, ReadingProgress } from '../../library-item';
import type { LibraryChangeDTO } from '../dto';
import { LibraryCommandInput } from './library-command-input.service';

export interface UpdateReadingProgressInput {
  accountId: string;
  readingId: string;
  progress: ProgressValue;
  timeZone?: string;
}

export type UpdateReadingProgressOutput = LibraryChangeDTO;

interface ValidatedProgressInput {
  accountId: string;
  readingId: string;
  progress: ProgressValue;
}

/** Updates a reading's current progress (page or percentage) after verifying ownership and page limits. */
export class UpdateReadingProgress implements UseCase<UpdateReadingProgressInput, UpdateReadingProgressOutput> {
  constructor(
    private readonly items: LibraryItemRepository,
    private readonly clock: () => Date,
  ) {}

  async execute(input: UpdateReadingProgressInput): Promise<Result<UpdateReadingProgressOutput>> {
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

    const updated = this.applyProgress(
      owned.instance,
      validated.instance.readingId,
      validated.instance.progress,
      input.timeZone,
    );
    if (updated.isFailure) {
      return Result.fail(updated.errors!);
    }

    const saved = await this.items.save(updated.instance);
    if (saved.isFailure) {
      return Result.fail(saved.errors!);
    }

    return Result.ok(LibraryCommandInput.toChangeDTO(updated.instance, null));
  }

  private validateInput(input: UpdateReadingProgressInput): Result<ValidatedProgressInput> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.readingId);
    const progress = ReadingProgress.tryCreate(input.progress);
    const combined = Result.combine([ids, progress]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok({
      accountId: ids.instance.accountId,
      readingId: ids.instance.targetId,
      progress: progress.instance.value,
    });
  }

  private applyProgress(
    book: LibraryItem,
    readingId: string,
    progress: ProgressValue,
    timeZone?: string,
  ): Result<LibraryItem> {
    const now = this.clock();
    const localDate = TimeZone.resolveOrDefault(timeZone).localDateOf(now);
    return book.updateProgress(readingId, progress, now, localDate);
  }
}
