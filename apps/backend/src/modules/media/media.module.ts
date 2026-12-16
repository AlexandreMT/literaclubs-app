import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { MediaAssetPrisma } from './provider/media-asset.prisma';
import { MediaImageStore } from './provider/media-image-store.provider';
import { MediaDocumentStore } from './provider/media-document-store.provider';
import {
  DocumentInfoPrisma,
  ImageUrlsPrisma,
} from './provider/media-read.prisma';
import { S3FileStorage } from './provider/s3-file-storage.provider';
import { S3PrivateFileStorage } from './provider/s3-private-file-storage.provider';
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
    S3PrivateFileStorage,
    SharpImageProcessor,
    MediaImageStore,
    ImageUrlsPrisma,
    MediaDocumentStore,
    DocumentInfoPrisma,
  ],
  exports: [
    MediaImageStore,
    ImageUrlsPrisma,
    S3FileStorage,
    MediaDocumentStore,
    DocumentInfoPrisma,
    S3PrivateFileStorage,
  ],
})
export class MediaModule {}
