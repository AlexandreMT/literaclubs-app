import { Result, UseCase } from '@literaclubs/shared';
import { MediaErrors } from '../../media.errors';
import { MediaAsset, MediaAssetRepository, PrivateFileStorageProvider } from '../../media-asset';

export type RemoveDocumentInput = { mediaId: string };

/**
 * Removes a private document: marks the record removed and deletes the file; removing it again changes nothing.
 * No owner check: the calling module has already checked its own permission.
 */
export class RemoveDocument implements UseCase<RemoveDocumentInput, void> {
  constructor(
    private readonly assets: MediaAssetRepository,
    private readonly storage: PrivateFileStorageProvider,
    private readonly clock: () => Date,
  ) {}

  async execute(input: RemoveDocumentInput): Promise<Result<void>> {
    const found = await this.loadPrivate(input.mediaId);
    if (found.isFailure) return Result.fail(found.errors!);
    if (found.instance.isRemoved) return Result.ok();

    const removed = found.instance.remove(this.clock());
    if (removed.isFailure) return Result.fail(removed.errors!);

    const saved = await this.assets.save(removed.instance);
    if (saved.isFailure) return Result.fail(saved.errors!);

    return this.storage.delete(removed.instance.storageKey);
  }

  private async loadPrivate(mediaId: string): Promise<Result<MediaAsset>> {
    const found = await this.assets.findById(mediaId);
    if (found.isFailure) return Result.fail(found.errors!);

    const asset = found.instance;
    return asset !== null && asset.isPrivate ? Result.ok(asset) : Result.fail(MediaErrors.MEDIA_NOT_FOUND);
  }
}
