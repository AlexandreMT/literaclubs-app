import { Result, UseCase } from '@literaclubs/shared';
import { MediaErrors } from '../../media.errors';
import { FileStorageProvider, MediaAsset, MediaAssetRepository } from '../../media-asset';

export type RemoveImageInput = { mediaId: string; ownerId: string };

/** Removes an owned image: marks the record removed and deletes the file; removing it again changes nothing. */
export class RemoveImage implements UseCase<RemoveImageInput, void> {
  constructor(
    private readonly assets: MediaAssetRepository,
    private readonly storage: FileStorageProvider,
    private readonly clock: () => Date,
  ) {}

  async execute(input: RemoveImageInput): Promise<Result<void>> {
    const owned = await this.loadOwned(input);
    if (owned.isFailure) return Result.fail(owned.errors!);
    if (owned.instance.isRemoved) return Result.ok();

    const removed = owned.instance.remove(this.clock());
    if (removed.isFailure) return Result.fail(removed.errors!);

    const saved = await this.assets.save(removed.instance);
    if (saved.isFailure) return Result.fail(saved.errors!);

    return this.storage.delete(removed.instance.storageKey);
  }

  private async loadOwned(input: RemoveImageInput): Promise<Result<MediaAsset>> {
    const found = await this.assets.findById(input.mediaId);
    if (found.isFailure) return Result.fail(found.errors!);

    const asset = found.instance;
    // A private document never goes through the public storage path: it answers as if it did not exist.
    return asset !== null && !asset.isPrivate && asset.isOwnedBy(input.ownerId)
      ? Result.ok(asset)
      : Result.fail(MediaErrors.MEDIA_NOT_FOUND);
  }
}
