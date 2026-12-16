import type { Result } from '@literaclubs/shared';
import type { StoredDocumentDTO } from '../dto';
import type { GetDocumentDownloadUrlInput, RemoveDocumentInput, StoreDocumentInput } from '../use-case';

// Public contract other modules (club) depend on; the backend implements it with StoreDocument, RemoveDocument
// and GetDocumentDownloadUrl. `remove` and `downloadUrl` do not check ownership: the calling module has already
// checked its own permission before it calls them.
export interface DocumentStoreProvider {
  store(input: StoreDocumentInput): Promise<Result<StoredDocumentDTO>>;
  remove(input: RemoveDocumentInput): Promise<Result<void>>;
  downloadUrl(input: GetDocumentDownloadUrlInput): Promise<Result<string>>;
}
