import type { DocumentStoreProvider } from '@literaclubs/media';
import { Result, type UseCase } from '@literaclubs/shared';
import type { ClubReadingRepository } from '../../club-reading';
import type { ClubReadingFilesRemovedOutput } from '../dto';
import type { ClubReadingAccess } from './club-reading-access.service';
import { ClubReadingCommandInput } from './club-reading-command-input.service';

export type RemoveClubReadingInput = { userId: string; clubSlug: string; readingSlug: string };

/** Removes a reading no discussion has reached yet; every file goes once the removal is saved. */
export class RemoveClubReading implements UseCase<RemoveClubReadingInput, ClubReadingFilesRemovedOutput> {
  constructor(
    private readonly access: ClubReadingAccess,
    private readonly readings: ClubReadingRepository,
    private readonly documents: DocumentStoreProvider,
    private readonly clock: () => Date,
  ) {}

  async execute(input: RemoveClubReadingInput): Promise<Result<ClubReadingFilesRemovedOutput>> {
    const loaded = await ClubReadingCommandInput.loadManaged(this.access, this.readings, input);
    if (loaded.isFailure) return Result.fail(loaded.errors!);
    const { reading } = loaded.instance;

    const removed = reading.remove(this.clock());
    if (removed.isFailure) return Result.fail(removed.errors!);
    const saved = await this.readings.save(removed.instance, reading.updatedAt);
    if (saved.isFailure) return Result.fail(saved.errors!);

    const orphanedMediaIds = await ClubReadingCommandInput.removeFiles(this.documents, reading.materials);
    return Result.ok({ orphanedMediaIds });
  }
}
