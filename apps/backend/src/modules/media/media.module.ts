import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { MediaAssetPrisma } from './provider/media-asset.prisma';
import { MediaImageStore } from './provider/media-image-store.provider';
import { ImageUrlsPrisma } from './provider/media-read.prisma';
import { S3FileStorage } from './provider/s3-file-storage.provider';
import { SharpImageProcessor } from './provider/sharp-image-processor.provider';
import { readStorageConfig, STORAGE_CONFIG } from './provider/storage.config';

@Module({
  imports: [DbModule],
  providers: [
    {
      provide: STORAGE_CONFIG,
      useFactory: () => readStorageConfig(process.env),
    },
    MediaAssetPrisma,
    S3FileStorage,
    SharpImageProcessor,
    MediaImageStore,
    ImageUrlsPrisma,
  ],
  exports: [MediaImageStore, ImageUrlsPrisma, S3FileStorage],
})
export class MediaModule {}
