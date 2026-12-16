import type { FindWorkEditionsQuery } from '@literaclubs/catalog';
import { Result, TimeZone, type UseCase } from '@literaclubs/shared';
import type { ClubReadingRepository } from '../../club-reading';
import type { ChangeClubReadingBookOutput } from '../dto';
import type { ClubReadingAccess } from './club-reading-access.service';
import { ClubReadingCommandInput } from './club-reading-command-input.service';

export type ChangeClubReadingBookInput = {
  userId: string;
  clubSlug: string;
  readingSlug: string;
  workId: string;
  editionId?: string | null;
  /** The reading's `updatedAt` the form was loaded with; a newer reading fails `CLUB_READING_CONFLICT`. */
  expectedUpdatedAt: string;
};

/** Swaps the book while the reading is still scheduled; the reading keeps its slug. */
export class ChangeClubReadingBook implements UseCase<ChangeClubReadingBookInput, ChangeClubReadingBookOutput> {
  constructor(
    private readonly access: ClubReadingAccess,
    private readonly readings: ClubReadingRepository,
    private readonly editions: FindWorkEditionsQuery,
    private readonly clock: () => Date,
  ) {}

  async execute(input: ChangeClubReadingBookInput): Promise<Result<ChangeClubReadingBookOutput>> {
    const loaded = await ClubReadingCommandInput.loadManagedAt(this.access, this.readings, input);
    if (loaded.isFailure) return Result.fail(loaded.errors!);
    const { viewer, reading } = loaded.instance;
    const book = await ClubReadingCommandInput.resolveBook(this.editions, input.workId, input.editionId);
    if (book.isFailure) return Result.fail(book.errors!);

    const now = this.clock();
    const outcome = reading.changeBook(book.instance, this.todayIn(viewer.timeZone, now), now);
    if (outcome.isFailure) return Result.fail(outcome.errors!);
    if (outcome.instance.kind === 'violation')
      return Result.ok({ outcome: 'rejected', violation: outcome.instance.violation });

    const saved = await this.readings.save(outcome.instance.reading, reading.updatedAt);
    return saved.isFailure ? Result.fail(saved.errors!) : Result.ok({ outcome: 'changed' });
  }

  private todayIn(timeZone: string, now: Date): string {
    return TimeZone.create(timeZone).localDateOf(now);
  }
}
