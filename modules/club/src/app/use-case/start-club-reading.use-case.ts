import type { FindWorkEditionsQuery, FindWorkSummariesQuery } from '@literaclubs/catalog';
import { Result, type DomainEventPublisher, type UseCase } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import {
  ClubReading,
  ClubReadingSlug,
  type ClubReadingBook,
  type ClubReadingRepository,
  type ScheduleOutcome,
  type StageInput,
} from '../../club-reading';
import type { ClubReadingStageFields, ClubReadingViewer, StartClubReadingOutput } from '../dto';
import type { ClubReadingAccess } from './club-reading-access.service';
import { ClubReadingCommandInput } from './club-reading-command-input.service';
import { ClubEvents } from './club-events.service';

export type StartClubReadingInput = {
  userId: string;
  clubSlug: string;
  workId: string;
  editionId?: string | null;
  startsOn: string;
  firstStage: ClubReadingStageFields;
};

/** Starts a club reading, already published, under the first free slug made from the book title. */
export class StartClubReading implements UseCase<StartClubReadingInput, StartClubReadingOutput> {
  constructor(
    private readonly access: ClubReadingAccess,
    private readonly readings: ClubReadingRepository,
    private readonly editions: FindWorkEditionsQuery,
    private readonly works: FindWorkSummariesQuery,
    private readonly events: DomainEventPublisher,
    private readonly clock: () => Date,
  ) {}

  async execute(input: StartClubReadingInput): Promise<Result<StartClubReadingOutput>> {
    const viewer = await this.access.forManaging(input.clubSlug, input.userId);
    if (viewer.isFailure) return Result.fail(viewer.errors!);
    const firstStage = ClubReadingCommandInput.toStageInput(input.firstStage, viewer.instance.timeZone);
    if (firstStage.isFailure) return Result.fail(firstStage.errors!);
    const book = await ClubReadingCommandInput.resolveBook(this.editions, input.workId, input.editionId);
    if (book.isFailure) return Result.fail(book.errors!);
    const slugBase = await this.loadSlugBase(input.workId);
    if (slugBase.isFailure) return Result.fail(slugBase.errors!);
    const slug = await this.firstFreeSlug(viewer.instance.clubId, slugBase.instance);
    if (slug.isFailure) return Result.fail(slug.errors!);

    const now = this.clock();
    const started = this.start(input, viewer.instance, book.instance, firstStage.instance, slug.instance, now);
    if (started.isFailure) return Result.fail(started.errors!);
    if (started.instance.kind === 'violation')
      return Result.ok({ outcome: 'rejected', violation: started.instance.violation });

    const created = await this.create(started.instance.reading, slugBase.instance);
    if (created.isFailure) return Result.fail(created.errors!);
    await ClubEvents.publishBestEffort(this.events, [ClubEvents.readingPublished(created.instance, now)]);
    return Result.ok({ outcome: 'started', slug: created.instance.slug });
  }

  private async loadSlugBase(workId: string): Promise<Result<string>> {
    const found = await this.works.execute([workId]);
    if (found.isFailure) return Result.fail(found.errors!);
    const work = found.instance[0];
    return work === undefined
      ? Result.fail(ClubErrors.CLUB_READING_BOOK_NOT_FOUND)
      : Result.ok(ClubReadingSlug.fromTitle(work.title));
  }

  private async firstFreeSlug(clubId: string, base: string): Promise<Result<string>> {
    const candidates = ClubReadingSlug.candidates(base);
    const taken = await this.readings.findLiveSlugs(clubId, candidates);
    if (taken.isFailure) return Result.fail(taken.errors!);
    const free = candidates.find((candidate) => !taken.instance.includes(candidate));
    return free === undefined ? Result.fail(ClubErrors.CLUB_READING_SLUG_TAKEN) : Result.ok(free);
  }

  private start(
    input: StartClubReadingInput,
    viewer: ClubReadingViewer,
    book: ClubReadingBook,
    firstStage: StageInput,
    slug: string,
    now: Date,
  ): Result<ScheduleOutcome> {
    return ClubReading.start({
      clubId: viewer.clubId,
      slug,
      workId: book.workId,
      editionId: book.editionId,
      totalPages: book.totalPages,
      startsOn: input.startsOn,
      firstStage,
      createdBy: input.userId,
      timeZone: viewer.timeZone,
      now,
    });
  }

  // Another reading may take the slug between the check and the insert: the free slug is computed again, once.
  private async create(reading: ClubReading, slugBase: string): Promise<Result<ClubReading>> {
    const first = await this.readings.create(reading);
    if (first.isOk) return Result.ok(reading);
    if (!first.errors!.includes(ClubErrors.CLUB_READING_SLUG_TAKEN)) return Result.fail(first.errors!);

    const slug = await this.firstFreeSlug(reading.clubId, slugBase);
    if (slug.isFailure) return Result.fail(slug.errors!);
    const renamed = reading.cloneWith({ slug: slug.instance });
    if (renamed.isFailure) return Result.fail(renamed.errors!);
    const second = await this.readings.create(renamed.instance);
    return second.isFailure ? Result.fail(second.errors!) : Result.ok(renamed.instance);
  }
}
