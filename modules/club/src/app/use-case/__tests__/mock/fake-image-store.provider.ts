import { Result } from '@literaclubs/shared';
import type { ImageStoreProvider, StoredImageDTO } from '@literaclubs/media';

type StoreInput = Parameters<ImageStoreProvider['store']>[0];
type RemoveInput = Parameters<ImageStoreProvider['remove']>[0];

export const STORED_MEDIA_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

export class FakeImageStoreProvider implements ImageStoreProvider {
  readonly stored: StoreInput[] = [];
  readonly removed: RemoveInput[] = [];
  failOnStore?: string;
  failOnRemove?: string;
  /** Makes `remove` reject instead of answering a failed result. */
  throwOnRemove = false;

  async store(input: StoreInput): Promise<Result<StoredImageDTO>> {
    this.stored.push(input);
    if (this.failOnStore) return Result.fail(this.failOnStore);
    return Result.ok({
      mediaId: STORED_MEDIA_ID,
      url: 'https://cdn.test/cover.webp',
      width: 1600,
      height: 900,
    });
  }

  async remove(input: RemoveInput): Promise<Result<void>> {
    this.removed.push(input);
    if (this.throwOnRemove) throw new Error('STORAGE_DOWN');
    return this.failOnRemove ? Result.fail(this.failOnRemove) : Result.ok();
  }
}
