import type { DocumentStoreProvider } from '@literaclubs/media';
import { Result, type UseCase } from '@literaclubs/shared';
import type { ClubReadingRepository } from '../../club-reading';
import type { ClubReadingFilesRemovedOutput } from '../dto';
import type { ClubReadingAccess } from './club-reading-access.service';
import { ClubReadingCommandInput } from './club-reading-command-input.service';

export type RemoveClubReadingStageInput = {
  userId: string;
  clubSlug: string;
  readingSlug: string;
  stageId: string;
  /** The reading's `updatedAt` the page was loaded with; a newer reading fails `CLUB_READING_CONFLICT`. */
  expectedUpdatedAt: string;
};

/** Removes a stage with its materials; their files are removed once the reading is saved. */
export class RemoveClubReadingStage implements UseCase<RemoveClubReadingStageInput, ClubReadingFilesRemovedOutput> {
  constructor(
    private readonly access: ClubReadingAccess,
    private readonly readings: ClubReadingRepository,
    private readonly documents: DocumentStoreProvider,
    private readonly clock: () => Date,
  ) {}

  async execute(input: RemoveClubReadingStageInput): Promise<Result<ClubReadingFilesRemovedOutput>> {
    const loaded = await ClubReadingCommandInput.loadManagedAt(this.access, this.readings, input);
    if (loaded.isFailure) return Result.fail(loaded.errors!);
    const { reading } = loaded.instance;

    const removed = reading.removeStage(input.stageId, this.clock());
    if (removed.isFailure) return Result.fail(removed.errors!);
    const saved = await this.readings.save(removed.instance.reading, reading.updatedAt);
    if (saved.isFailure) return Result.fail(saved.errors!);

    const orphanedMediaIds = await ClubReadingCommandInput.removeFiles(
      this.documents,
      removed.instance.removedMaterials,
    );
    return Result.ok({ orphanedMediaIds });
  }
}
