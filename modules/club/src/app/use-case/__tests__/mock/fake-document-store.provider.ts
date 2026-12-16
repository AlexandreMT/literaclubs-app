import { Result } from '@literaclubs/shared';
import type { DocumentStoreProvider, StoredDocumentDTO } from '@literaclubs/media';

type StoreInput = Parameters<DocumentStoreProvider['store']>[0];
type RemoveInput = Parameters<DocumentStoreProvider['remove']>[0];
type DownloadInput = Parameters<DocumentStoreProvider['downloadUrl']>[0];

export const STORED_DOCUMENT_ID = '99999999-9999-4999-8999-999999999999';

export class FakeDocumentStoreProvider implements DocumentStoreProvider {
  readonly stored: StoreInput[] = [];
  readonly removed: RemoveInput[] = [];
  failOnStore?: string;
  /** Media ids whose removal answers a failed result. */
  readonly failingRemovals = new Set<string>();
  /** Media ids whose file is gone: `downloadUrl` answers `MEDIA_NOT_FOUND`. */
  readonly missingMedia = new Set<string>();
  /** Makes `remove` reject instead of answering a failed result. */
  throwOnRemove = false;

  async store(input: StoreInput): Promise<Result<StoredDocumentDTO>> {
    this.stored.push(input);
    if (this.failOnStore) return Result.fail(this.failOnStore);
    return Result.ok({ mediaId: STORED_DOCUMENT_ID, mimeType: 'application/pdf', byteSize: input.bytes.length });
  }

  async remove(input: RemoveInput): Promise<Result<void>> {
    this.removed.push(input);
    if (this.throwOnRemove) throw new Error('STORAGE_DOWN');
    return this.failingRemovals.has(input.mediaId) ? Result.fail('STORAGE_DOWN') : Result.ok();
  }

  async downloadUrl(input: DownloadInput): Promise<Result<string>> {
    if (this.missingMedia.has(input.mediaId)) return Result.fail('MEDIA_NOT_FOUND');
    return Result.ok(`https://private.test/${input.mediaId}`);
  }
}
