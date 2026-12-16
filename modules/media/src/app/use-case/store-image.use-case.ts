import { Id, Result, UseCase } from '@literaclubs/shared';
import {
  ACCEPTED_IMAGE_FORMATS,
  IMAGE_MAX_BYTES,
  IMAGE_MAX_WIDTH,
  IMAGE_WEBP_QUALITY,
  STORED_IMAGE_MIME_TYPE,
} from '../../media.constant';
import { MediaErrors } from '../../media.errors';
import {
  FileStorageProvider,
  ImageInfo,
  ImageProcessorProvider,
  ImagePurpose,
  MediaAccess,
  MediaAsset,
  MediaAssetRepository,
  MediaAssetStatus,
  ProcessedImage,
  storageKeyFor,
} from '../../media-asset';
import type { StoredImageDTO } from '../dto';

export type StoreImageInput = { ownerId: string; purpose: ImagePurpose; bytes: Uint8Array };

/** Validates an uploaded image from its bytes, stores it as WebP and records it. */
export class StoreImage implements UseCase<StoreImageInput, StoredImageDTO> {
  constructor(
    private readonly assets: MediaAssetRepository,
    private readonly storage: FileStorageProvider,
    private readonly processor: ImageProcessorProvider,
  ) {}

  async execute(input: StoreImageInput): Promise<Result<StoredImageDTO>> {
    const size = this.ensureWithinSize(input.bytes);
    if (size.isFailure) return Result.fail(size.errors!);

    const info = await this.inspect(input.bytes);
    if (info.isFailure) return Result.fail(info.errors!);

    const orientation = this.ensureLandscape(info.instance);
    if (orientation.isFailure) return Result.fail(orientation.errors!);

    const processed = await this.convert(input.bytes);
    if (processed.isFailure) return Result.fail(processed.errors!);

    const mediaId = Id.createUUID();
    const asset = this.buildAsset(mediaId, input, processed.instance);
    if (asset.isFailure) return Result.fail(asset.errors!);

    return this.storeAndRecord(asset.instance, processed.instance);
  }

  private ensureWithinSize(bytes: Uint8Array): Result<void> {
    return bytes.length > IMAGE_MAX_BYTES ? Result.fail(MediaErrors.IMAGE_TOO_LARGE) : Result.ok();
  }

  private async inspect(bytes: Uint8Array): Promise<Result<ImageInfo>> {
    const inspected = await this.processor.inspect(bytes);
    if (inspected.isFailure) return Result.fail(inspected.errors!);

    const info = inspected.instance;
    const accepted = info !== null && (ACCEPTED_IMAGE_FORMATS as readonly string[]).includes(info.format);
    return accepted ? Result.ok(info) : Result.fail(MediaErrors.IMAGE_INVALID_TYPE);
  }

  private ensureLandscape(info: ImageInfo): Result<void> {
    return info.width > info.height ? Result.ok() : Result.fail(MediaErrors.IMAGE_NOT_LANDSCAPE);
  }

  /** A file whose header passed but whose data cannot be decoded (corrupt, truncated, oversized) is not an image. */
  private async convert(bytes: Uint8Array): Promise<Result<ProcessedImage>> {
    const processed = await this.processor.toWebp(bytes, { maxWidth: IMAGE_MAX_WIDTH, quality: IMAGE_WEBP_QUALITY });
    return processed.isFailure ? Result.fail(MediaErrors.IMAGE_INVALID_TYPE) : processed;
  }

  private buildAsset(mediaId: string, input: StoreImageInput, processed: ProcessedImage): Result<MediaAsset> {
    return MediaAsset.tryCreate({
      id: mediaId,
      ownerId: input.ownerId,
      storageKey: storageKeyFor(input.purpose, mediaId),
      mimeType: STORED_IMAGE_MIME_TYPE,
      byteSize: processed.bytes.length,
      width: processed.width,
      height: processed.height,
      access: MediaAccess.Public,
      status: MediaAssetStatus.Ready,
      removedAt: null,
    });
  }

  private async storeAndRecord(asset: MediaAsset, processed: ProcessedImage): Promise<Result<StoredImageDTO>> {
    const stored = await this.storage.put(asset.storageKey, processed.bytes, STORED_IMAGE_MIME_TYPE);
    if (stored.isFailure) return Result.fail(stored.errors!);

    const created = await this.assets.create(asset);
    if (created.isFailure) {
      // Compensation: do not leave an orphan file behind; the repository's error is the one reported.
      await this.storage.delete(asset.storageKey);
      return Result.fail(created.errors!);
    }

    return Result.ok({
      mediaId: asset.id,
      url: this.storage.publicUrl(asset.storageKey),
      width: processed.width,
      height: processed.height,
    });
  }
}
