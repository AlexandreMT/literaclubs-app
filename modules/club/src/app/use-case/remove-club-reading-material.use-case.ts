import type { DocumentStoreProvider } from '@literaclubs/media';
import { Result, type UseCase } from '@literaclubs/shared';
import type { ClubReadingRepository } from '../../club-reading';
import type { RemoveClubReadingMaterialOutput } from '../dto';
import type { ClubReadingAccess } from './club-reading-access.service';
import { ClubReadingCommandInput } from './club-reading-command-input.service';

export type RemoveClubReadingMaterialInput = {
  userId: string;
  clubSlug: string;
  readingSlug: string;
  materialId: string;
};

/** Removes a material; its file is removed once the reading is saved. */
export class RemoveClubReadingMaterial implements UseCase<
  RemoveClubReadingMaterialInput,
  RemoveClubReadingMaterialOutput
> {
  constructor(
    private readonly access: ClubReadingAccess,
    private readonly readings: ClubReadingRepository,
    private readonly documents: DocumentStoreProvider,
    private readonly clock: () => Date,
  ) {}

  async execute(input: RemoveClubReadingMaterialInput): Promise<Result<RemoveClubReadingMaterialOutput>> {
    const loaded = await ClubReadingCommandInput.loadManaged(this.access, this.readings, input);
    if (loaded.isFailure) return Result.fail(loaded.errors!);
    const { reading } = loaded.instance;

    const removed = reading.removeMaterial(input.materialId, this.clock());
    if (removed.isFailure) return Result.fail(removed.errors!);
    const saved = await this.readings.save(removed.instance.reading, reading.updatedAt);
    if (saved.isFailure) return Result.fail(saved.errors!);

    const orphaned = await ClubReadingCommandInput.removeFiles(this.documents, [removed.instance.removed]);
    return Result.ok({ orphanedMediaId: orphaned[0] ?? null });
  }
}
