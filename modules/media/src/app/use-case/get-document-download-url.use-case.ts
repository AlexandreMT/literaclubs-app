import { Result, UseCase } from '@literaclubs/shared';
import { DOCUMENT_DOWNLOAD_TTL_SECONDS } from '../../media.constant';
import { MediaErrors } from '../../media.errors';
import { MediaAssetRepository, PrivateFileStorageProvider } from '../../media-asset';

export type GetDocumentDownloadUrlInput = { mediaId: string; baseName: string };

/**
 * A short-lived signed URL for a ready private document; the downloaded file is named `baseName` plus the stored
 * type's extension. No permission check: the calling module has already checked its own.
 */
export class GetDocumentDownloadUrl implements UseCase<GetDocumentDownloadUrlInput, string> {
  constructor(
    private readonly assets: MediaAssetRepository,
    private readonly storage: PrivateFileStorageProvider,
  ) {}

  async execute(input: GetDocumentDownloadUrlInput): Promise<Result<string>> {
    const found = await this.assets.findById(input.mediaId);
    if (found.isFailure) return Result.fail(found.errors!);

    const asset = found.instance;
    if (asset === null || !asset.isPrivate || asset.isRemoved) return Result.fail(MediaErrors.MEDIA_NOT_FOUND);

    const extension = asset.storageKey.split('.').pop();
    return this.storage.signedDownloadUrl(asset.storageKey, {
      expiresInSeconds: DOCUMENT_DOWNLOAD_TTL_SECONDS,
      fileName: `${input.baseName}.${extension}`,
    });
  }
}
