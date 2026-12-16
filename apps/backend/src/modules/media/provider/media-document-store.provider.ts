import { Injectable } from '@nestjs/common';
import {
  DocumentStoreProvider,
  GetDocumentDownloadUrl,
  GetDocumentDownloadUrlInput,
  RemoveDocument,
  RemoveDocumentInput,
  StoredDocumentDTO,
  StoreDocument,
  StoreDocumentInput,
} from '@literaclubs/media';
import { Result } from '@literaclubs/shared';
import { MediaAssetPrisma } from './media-asset.prisma';
import { S3PrivateFileStorage } from './s3-private-file-storage.provider';

/** The contract other modules use to store, remove and download private documents; wires the use cases with the real adapters. */
@Injectable()
export class MediaDocumentStore implements DocumentStoreProvider {
  private readonly storeDocument: StoreDocument;
  private readonly removeDocument: RemoveDocument;
  private readonly getDownloadUrl: GetDocumentDownloadUrl;

  constructor(assets: MediaAssetPrisma, storage: S3PrivateFileStorage) {
    this.storeDocument = new StoreDocument(assets, storage);
    this.removeDocument = new RemoveDocument(assets, storage, () => new Date());
    this.getDownloadUrl = new GetDocumentDownloadUrl(assets, storage);
  }

  store(input: StoreDocumentInput): Promise<Result<StoredDocumentDTO>> {
    return this.storeDocument.execute(input);
  }

  remove(input: RemoveDocumentInput): Promise<Result<void>> {
    return this.removeDocument.execute(input);
  }

  downloadUrl(input: GetDocumentDownloadUrlInput): Promise<Result<string>> {
    return this.getDownloadUrl.execute(input);
  }
}
