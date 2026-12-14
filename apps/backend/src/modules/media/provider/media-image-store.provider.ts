import { Injectable } from '@nestjs/common';
import {
  ImageStoreProvider,
  RemoveImage,
  RemoveImageInput,
  StoredImageDTO,
  StoreImage,
  StoreImageInput,
} from '@literaclubs/media';
import { Result } from '@literaclubs/shared';
import { MediaAssetPrisma } from './media-asset.prisma';
import { S3FileStorage } from './s3-file-storage.provider';
import { SharpImageProcessor } from './sharp-image-processor.provider';

/** The contract other modules use to store and remove images; wires the use cases with the real adapters. */
@Injectable()
export class MediaImageStore implements ImageStoreProvider {
  private readonly storeImage: StoreImage;
  private readonly removeImage: RemoveImage;

  constructor(
    assets: MediaAssetPrisma,
    storage: S3FileStorage,
    processor: SharpImageProcessor,
  ) {
    this.storeImage = new StoreImage(assets, storage, processor);
    this.removeImage = new RemoveImage(assets, storage, () => new Date());
  }

  store(input: StoreImageInput): Promise<Result<StoredImageDTO>> {
    return this.storeImage.execute(input);
  }

  remove(input: RemoveImageInput): Promise<Result<void>> {
    return this.removeImage.execute(input);
  }
}
