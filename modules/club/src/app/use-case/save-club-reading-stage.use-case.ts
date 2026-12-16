import { Result, type DomainEventPublisher, type UseCase } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import type { ClubReading, ClubReadingRepository, ScheduleOutcome, StageInput } from '../../club-reading';
import type { ClubReadingStageFields, SaveClubReadingStageOutput } from '../dto';
import type { ClubReadingAccess } from './club-reading-access.service';
import { ClubReadingCommandInput } from './club-reading-command-input.service';
import { ClubEvents } from './club-events.service';

export type SaveClubReadingStageInput = {
  userId: string;
  clubSlug: string;
  readingSlug: string;
  /** Absent to append a stage at the end. */
  stageId?: string;
  /** Only with stage 1: moves the start of the reading. */
  startsOn?: string;
  stage: ClubReadingStageFields;
  /** The reading's `updatedAt` the form was loaded with; a newer reading fails `CLUB_READING_CONFLICT`. */
  expectedUpdatedAt: string;
};

/** Appends a stage, or rewrites one (stage 1 may also move the start), under the schedule rules. */
export class SaveClubReadingStage implements UseCase<SaveClubReadingStageInput, SaveClubReadingStageOutput> {
  constructor(
    private readonly access: ClubReadingAccess,
    private readonly readings: ClubReadingRepository,
    private readonly events: DomainEventPublisher,
    private readonly clock: () => Date,
  ) {}

  async execute(input: SaveClubReadingStageInput): Promise<Result<SaveClubReadingStageOutput>> {
    const loaded = await ClubReadingCommandInput.loadManagedAt(this.access, this.readings, input);
    if (loaded.isFailure) return Result.fail(loaded.errors!);
    const { viewer, reading } = loaded.instance;
    const stage = ClubReadingCommandInput.toStageInput(input.stage, viewer.timeZone);
    if (stage.isFailure) return Result.fail(stage.errors!);

    const now = this.clock();
    const outcome = this.apply(reading, input, stage.instance, viewer.timeZone, now);
    if (outcome.isFailure) return Result.fail(outcome.errors!);
    if (outcome.instance.kind === 'violation')
      return Result.ok({ outcome: 'rejected', violation: outcome.instance.violation });

    const changed = outcome.instance.reading;
    const saved = await this.readings.save(changed, reading.updatedAt);
    if (saved.isFailure) return Result.fail(saved.errors!);
    const savedStage = this.savedStage(changed, input.stageId);
    await ClubEvents.publishBestEffort(this.events, [ClubEvents.readingStageSaved(changed, savedStage, now)]);
    return Result.ok({ outcome: 'saved', stageId: savedStage.id });
  }

  private apply(
    reading: ClubReading,
    input: SaveClubReadingStageInput,
    stage: StageInput,
    timeZone: string,
    now: Date,
  ): Result<ScheduleOutcome> {
    if (input.stageId !== undefined) return reading.updateStage(input.stageId, stage, timeZone, now, input.startsOn);
    // A new stage is never stage 1, so it cannot move the start.
    if (input.startsOn !== undefined) return Result.fail(ClubErrors.CLUB_READING_STARTS_ON_INVALID);
    return reading.addStage(stage, timeZone, now);
  }

  // The rewritten stage, or the appended one (always the last).
  private savedStage(reading: ClubReading, stageId: string | undefined): { id: string; position: number } {
    const stage =
      stageId === undefined
        ? reading.stages[reading.stages.length - 1]!
        : reading.stages.find((s) => s.id === stageId)!;
    return { id: stage.id!, position: stage.position };
  }
}
