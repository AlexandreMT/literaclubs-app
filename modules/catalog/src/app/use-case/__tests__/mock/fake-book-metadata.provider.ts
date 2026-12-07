import { Result } from '@literaclubs/shared';
import type { BookCandidate, BookMetadataProvider, Isbn } from '../../../../edition';
import type { ExternalRef } from '../../../../record';

export class FakeBookMetadataProvider implements BookMetadataProvider {
  isbnResult: BookCandidate | null = null;
  externalResult: BookCandidate | null = null;
  failWith?: string;
  readonly isbnCalls: string[] = [];
  readonly externalCalls: ExternalRef[] = [];

  async search(): Promise<Result<BookCandidate[]>> {
    return Result.ok([]);
  }

  async findByIsbn(isbn: Isbn): Promise<Result<BookCandidate | null>> {
    this.isbnCalls.push(isbn.isbn13);
    return this.failWith ? Result.fail(this.failWith) : Result.ok(this.isbnResult);
  }

  async findByExternalId(ref: ExternalRef): Promise<Result<BookCandidate | null>> {
    this.externalCalls.push(ref);
    return this.failWith ? Result.fail(this.failWith) : Result.ok(this.externalResult);
  }
}
