import type { Result } from '@literaclubs/shared';
import type { ImageUrlDTO } from '../dto';

// Reads media_asset: the public URL of each ready asset in `mediaIds`; removed or unknown ids are left out.
export interface FindImageUrlsQuery {
  execute(mediaIds: string[]): Promise<Result<ImageUrlDTO[]>>;
}
