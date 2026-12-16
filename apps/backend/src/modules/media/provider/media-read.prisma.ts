import { Injectable } from '@nestjs/common';
import {
  DocumentInfoDTO,
  FindDocumentInfoQuery,
  FindImageUrlsQuery,
  ImageUrlDTO,
  MediaAccess,
  MediaAssetStatus,
} from '@literaclubs/media';
import { Result } from '@literaclubs/shared';
import { PrismaService } from '../../../db/prisma.service';
import { S3FileStorage } from './s3-file-storage.provider';

@Injectable()
export class ImageUrlsPrisma implements FindImageUrlsQuery {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: S3FileStorage,
  ) {}

  /** Public URL of each ready public asset in `mediaIds`; removed or unknown ids are left out. */
  async execute(mediaIds: string[]): Promise<Result<ImageUrlDTO[]>> {
    return Result.tryAsync(async () => {
      if (mediaIds.length === 0) return [];
      const rows = await this.prisma.client.mediaAsset.findMany({
        where: {
          id: { in: mediaIds },
          status: MediaAssetStatus.Ready,
          access: MediaAccess.Public,
        },
        select: { id: true, storageKey: true },
      });
      return rows.map((row) => ({
        mediaId: row.id,
        url: this.storage.publicUrl(row.storageKey),
      }));
    });
  }
}

@Injectable()
export class DocumentInfoPrisma implements FindDocumentInfoQuery {
  constructor(private readonly prisma: PrismaService) {}

  /** Type and size of each ready private asset in `mediaIds`; removed, public or unknown ids are left out. */
  async execute(mediaIds: string[]): Promise<Result<DocumentInfoDTO[]>> {
    return Result.tryAsync(async () => {
      if (mediaIds.length === 0) return [];
      const rows = await this.prisma.client.mediaAsset.findMany({
        where: {
          id: { in: mediaIds },
          status: MediaAssetStatus.Ready,
          access: MediaAccess.Private,
        },
        select: { id: true, mimeType: true, byteSize: true },
      });
      return rows.map((row) => ({
        mediaId: row.id,
        mimeType: row.mimeType,
        byteSize: row.byteSize,
      }));
    });
  }
}
