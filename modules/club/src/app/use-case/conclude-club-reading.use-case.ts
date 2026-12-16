import { Result, type DomainEventPublisher, type UseCase } from '@literaclubs/shared';
import type { ClubReadingRepository } from '../../club-reading';
import type { ClubReadingAccess } from './club-reading-access.service';
import { ClubReadingCommandInput } from './club-reading-command-input.service';
import { ClubEvents } from './club-events.service';

export type ConcludeClubReadingInput = { userId: string; clubSlug: string; readingSlug: string };

/** Records the conclusion of a reading. */
export class ConcludeClubReading implements UseCase<ConcludeClubReadingInput, void> {
  constructor(
    private readonly access: ClubReadingAccess,
    private readonly readings: ClubReadingRepository,
    private readonly events: DomainEventPublisher,
    private readonly clock: () => Date,
  ) {}

  async execute(input: ConcludeClubReadingInput): Promise<Result<void>> {
    const loaded = await ClubReadingCommandInput.loadManaged(this.access, this.readings, input);
    if (loaded.isFailure) return Result.fail(loaded.errors!);
    const { reading } = loaded.instance;

    const now = this.clock();
    const concluded = reading.conclude(now);
    if (concluded.isFailure) return Result.fail(concluded.errors!);
    const saved = await this.readings.save(concluded.instance, reading.updatedAt);
    if (saved.isFailure) return Result.fail(saved.errors!);

    await ClubEvents.publishBestEffort(this.events, [ClubEvents.readingConcluded(concluded.instance, now)]);
    return Result.ok();
  }
}
