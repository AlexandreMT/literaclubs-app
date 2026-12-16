import { Id, Result, UseCase } from '@literaclubs/shared';
import { DOCUMENT_MAX_BYTES } from '../../media.constant';
import { MediaErrors } from '../../media.errors';
import {
  detectDocumentType,
  DocumentPurpose,
  documentStorageKeyFor,
  DocumentType,
  MediaAccess,
  MediaAsset,
  MediaAssetRepository,
  MediaAssetStatus,
  PrivateFileStorageProvider,
} from '../../media-asset';
import type { StoredDocumentDTO } from '../dto';

export type StoreDocumentInput = { ownerId: string; purpose: DocumentPurpose; bytes: Uint8Array };

/** Validates an uploaded document from its bytes and stores it unchanged in private storage. */
export class StoreDocument implements UseCase<StoreDocumentInput, StoredDocumentDTO> {
  constructor(
    private readonly assets: MediaAssetRepository,
    private readonly storage: PrivateFileStorageProvider,
  ) {}

  async execute(input: StoreDocumentInput): Promise<Result<StoredDocumentDTO>> {
    if (input.bytes.length > DOCUMENT_MAX_BYTES) return Result.fail(MediaErrors.DOCUMENT_TOO_LARGE);

    const type = detectDocumentType(input.bytes);
    if (type === null) return Result.fail(MediaErrors.DOCUMENT_INVALID_TYPE);

    const asset = this.buildAsset(Id.createUUID(), input, type);
    if (asset.isFailure) return Result.fail(asset.errors!);

    return this.storeAndRecord(asset.instance, input.bytes);
  }

  private buildAsset(mediaId: string, input: StoreDocumentInput, type: DocumentType): Result<MediaAsset> {
    return MediaAsset.tryCreate({
      id: mediaId,
      ownerId: input.ownerId,
      storageKey: documentStorageKeyFor(input.purpose, mediaId, type.extension),
      mimeType: type.mimeType,
      byteSize: input.bytes.length,
      width: null,
      height: null,
      access: MediaAccess.Private,
      status: MediaAssetStatus.Ready,
      removedAt: null,
    });
  }

  private async storeAndRecord(asset: MediaAsset, bytes: Uint8Array): Promise<Result<StoredDocumentDTO>> {
    const stored = await this.storage.put(asset.storageKey, bytes, asset.mimeType);
    if (stored.isFailure) return Result.fail(stored.errors!);

    const created = await this.assets.create(asset);
    if (created.isFailure) {
      // Compensation: do not leave an orphan file behind; the repository's error is the one reported.
      await this.storage.delete(asset.storageKey);
      return Result.fail(created.errors!);
    }

    return Result.ok({ mediaId: asset.id, mimeType: asset.mimeType, byteSize: asset.byteSize });
  }
}
