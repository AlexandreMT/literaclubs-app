import { Result } from '@literaclubs/shared';
import type { MediaAsset, MediaAssetRepository } from '../../../../media-asset';

export class InMemoryMediaAssetRepository implements MediaAssetRepository {
  readonly items = new Map<string, MediaAsset>();
  failCreateWith: string | null = null;

  async create(asset: MediaAsset): Promise<Result<void>> {
    if (this.failCreateWith) return Result.fail(this.failCreateWith);
    this.items.set(asset.id, asset);
    return Result.ok();
  }

  async save(asset: MediaAsset): Promise<Result<void>> {
    this.items.set(asset.id, asset);
    return Result.ok();
  }

  async findById(id: string): Promise<Result<MediaAsset | null>> {
    return Result.ok(this.items.get(id) ?? null);
  }
}
