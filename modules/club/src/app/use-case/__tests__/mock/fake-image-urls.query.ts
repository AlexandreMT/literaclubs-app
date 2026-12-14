import { Result } from '@literaclubs/shared';
import type { FindImageUrlsQuery, ImageUrlDTO } from '@literaclubs/media';

/** Answers `https://cdn.test/<mediaId>.webp` for every id in `known`. */
export class FakeImageUrlsQuery implements FindImageUrlsQuery {
  readonly known = new Set<string>();

  async execute(mediaIds: string[]): Promise<Result<ImageUrlDTO[]>> {
    return Result.ok(
      mediaIds
        .filter((id) => this.known.has(id))
        .map((mediaId) => ({ mediaId, url: `https://cdn.test/${mediaId}.webp` })),
    );
  }
}
