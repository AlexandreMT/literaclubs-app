import type { Result } from '@literaclubs/shared';
import type { MediaAsset } from '../model';

export interface MediaAssetRepository {
  create(asset: MediaAsset): Promise<Result<void>>;
  save(asset: MediaAsset): Promise<Result<void>>;
  findById(id: string): Promise<Result<MediaAsset | null>>;
}
