import { Injectable } from '@nestjs/common';
import {
  MediaAccess,
  MediaAsset,
  MediaAssetRepository,
  MediaAssetStatus,
  MediaErrors,
} from '@literaclubs/media';
import { Result, TransactionContext } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

type MediaAssetRow = Prisma.MediaAssetGetPayload<object>;

function toDomain(row: MediaAssetRow): Result<MediaAsset> {
  return MediaAsset.tryCreate({
    id: row.id,
    ownerId: row.ownerId,
    storageKey: row.storageKey,
    mimeType: row.mimeType,
    byteSize: row.byteSize,
    width: row.width,
    height: row.height,
    // TODO(LC-33 task 3): read the access column; until then every persisted asset is a public image.
    access: MediaAccess.Public,
    status: row.status as MediaAssetStatus,
    removedAt: row.removedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

@Injectable()
export class MediaAssetPrisma implements MediaAssetRepository {
  constructor(private readonly prisma: PrismaService) {}

  private clientOf(tx?: TransactionContext): Prisma.TransactionClient {
    return (
      (tx as PrismaTransactionContext | undefined)?.client ?? this.prisma.client
    );
  }

  async create(
    asset: MediaAsset,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    // TODO(LC-33 task 3): persist private documents (nullable dimensions, access column).
    if (asset.width === null || asset.height === null) {
      return Result.fail(MediaErrors.MEDIA_ASSET_INVALID);
    }
    const { width, height } = asset;
    return Result.tryAsync(async () => {
      await this.clientOf(tx).mediaAsset.create({
        data: {
          id: asset.id,
          ownerId: asset.ownerId,
          storageKey: asset.storageKey,
          mimeType: asset.mimeType,
          byteSize: asset.byteSize,
          width,
          height,
          status: asset.status,
          removedAt: asset.removedAt,
          createdAt: asset.createdAt,
          updatedAt: asset.updatedAt,
        },
      });
    });
  }

  async save(
    asset: MediaAsset,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      await this.clientOf(tx).mediaAsset.update({
        where: { id: asset.id },
        data: {
          status: asset.status,
          removedAt: asset.removedAt,
          updatedAt: asset.updatedAt,
        },
      });
    });
  }

  async findById(
    id: string,
    tx?: TransactionContext,
  ): Promise<Result<MediaAsset | null>> {
    return Result.tryAsync(async () => {
      const row = await this.clientOf(tx).mediaAsset.findUnique({
        where: { id },
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }
}
