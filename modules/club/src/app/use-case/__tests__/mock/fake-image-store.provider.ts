import { Result } from '@literaclubs/shared';
import type { ImageStoreProvider, StoredImageDTO } from '@literaclubs/media';

type StoreInput = Parameters<ImageStoreProvider['store']>[0];
type RemoveInput = Parameters<ImageStoreProvider['remove']>[0];

export class FakeImageStoreProvider implements ImageStoreProvider {
  readonly stored: StoreInput[] = [];
  readonly removed: RemoveInput[] = [];
  failOnRemove?: string;

  async store(input: StoreInput): Promise<Result<StoredImageDTO>> {
    this.stored.push(input);
    return Result.ok({
      mediaId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
      url: 'https://cdn.test/cover.webp',
      width: 1600,
      height: 900,
    });
  }

  async remove(input: RemoveInput): Promise<Result<void>> {
    this.removed.push(input);
    return this.failOnRemove ? Result.fail(this.failOnRemove) : Result.ok();
  }
}
