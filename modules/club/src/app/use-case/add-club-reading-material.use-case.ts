import type { DocumentStoreProvider } from '@literaclubs/media';
import { Result, type DomainEventPublisher, type UseCase } from '@literaclubs/shared';
import { ClubErrors } from '../../club.errors';
import { ClubReadingMaterialKind, type ClubReadingRepository } from '../../club-reading';
import type { ClubReadingAccess } from './club-reading-access.service';
import { ClubReadingCommandInput } from './club-reading-command-input.service';
import { ClubEvents } from './club-events.service';

const MATERIAL_PURPOSE = 'club-reading-material';

export type AddClubReadingMaterialInput = {
  userId: string;
  clubSlug: string;
  readingSlug: string;
  /** `null` for a material of the whole reading. */
  stageId: string | null;
  title: string;
  description?: string | null;
  /** A link material; exclusive with `file`. */
  url?: string | null;
  /** A file material; exclusive with `url`. */
  file?: Uint8Array | null;
};

/** Adds a file or a link to a stage or to the whole reading; the file is stored only once the material is valid. */
export class AddClubReadingMaterial implements UseCase<AddClubReadingMaterialInput, { materialId: string }> {
  constructor(
    private readonly access: ClubReadingAccess,
    private readonly readings: ClubReadingRepository,
    private readonly documents: DocumentStoreProvider,
    private readonly events: DomainEventPublisher,
    private readonly clock: () => Date,
  ) {}

  async execute(input: AddClubReadingMaterialInput): Promise<Result<{ materialId: string }>> {
    const loaded = await ClubReadingCommandInput.loadManaged(this.access, this.readings, input);
    if (loaded.isFailure) return Result.fail(loaded.errors!);
    const { reading } = loaded.instance;

    const file = input.file ?? null;
    const url = input.url ?? null;
    if ((file === null) === (url === null)) return Result.fail(ClubErrors.CLUB_READING_MATERIAL_KIND_INVALID);
    const draft = {
      stageId: input.stageId,
      title: input.title,
      description: input.description ?? null,
      kind: file === null ? ClubReadingMaterialKind.Link : ClubReadingMaterialKind.File,
      url,
    };
    const valid = reading.validateMaterial(draft);
    if (valid.isFailure) return Result.fail(valid.errors!);

    const stored = file === null ? Result.ok<string | null>(null) : await this.store(input.userId, file);
    if (stored.isFailure) return Result.fail(stored.errors!);
    const mediaId = stored.instance;

    const now = this.clock();
    const added = reading.addMaterial({ ...draft, mediaId, addedBy: input.userId }, now);
    const saved = added.isFailure
      ? Result.fail<void>(added.errors!)
      : await this.readings.save(added.instance.reading, reading.updatedAt);
    if (saved.isFailure) {
      if (mediaId !== null) await ClubReadingCommandInput.removeFiles(this.documents, [{ mediaId }]);
      return Result.fail(saved.errors!);
    }

    const { materialId } = added.instance;
    await ClubEvents.publishBestEffort(this.events, [
      ClubEvents.readingMaterialAdded(added.instance.reading, { id: materialId, stageId: input.stageId }, now),
    ]);
    return Result.ok({ materialId });
  }

  private async store(ownerId: string, bytes: Uint8Array): Promise<Result<string | null>> {
    const stored = await this.documents.store({ ownerId, purpose: MATERIAL_PURPOSE, bytes });
    return stored.isFailure ? Result.fail(stored.errors!) : Result.ok(stored.instance.mediaId);
  }
}
