import { Result } from '@literaclubs/shared';
import type { DocumentInfoDTO, FindDocumentInfoQuery } from '@literaclubs/media';

export class FakeDocumentInfoQuery implements FindDocumentInfoQuery {
  readonly documents = new Map<string, DocumentInfoDTO>();
  calls: string[][] = [];

  add(document: DocumentInfoDTO): void {
    this.documents.set(document.mediaId, document);
  }

  async execute(mediaIds: string[]): Promise<Result<DocumentInfoDTO[]>> {
    this.calls.push([...mediaIds]);
    return Result.ok(mediaIds.flatMap((id) => this.documents.get(id) ?? []));
  }
}
