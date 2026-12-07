import { Injectable } from '@nestjs/common';
import {
  BookCandidate,
  BookMetadataProvider,
  CatalogErrors,
  ExternalProvider,
  ExternalRef,
  Isbn,
} from '@literaclubs/catalog';
import { Result } from '@literaclubs/shared';
import { BrasilApiBookMetadata } from './brasil-api-book-metadata.provider';
import { OpenLibraryBookMetadata } from './open-library-book-metadata.provider';

function isComplete(candidate: BookCandidate): boolean {
  return (
    candidate.work.title.trim() !== '' &&
    candidate.work.authors.some((name) => name.trim() !== '')
  );
}

/** The one source the catalog talks to: BrasilAPI first for Brazilian ISBNs, Open Library for the rest. */
@Injectable()
export class ChainedBookMetadata implements BookMetadataProvider {
  constructor(
    private readonly openLibrary: OpenLibraryBookMetadata,
    private readonly brasilApi: BrasilApiBookMetadata,
  ) {}

  search(query: string, limit: number): Promise<Result<BookCandidate[]>> {
    return this.openLibrary.search(query, limit);
  }

  async findByIsbn(isbn: Isbn): Promise<Result<BookCandidate | null>> {
    const sources = isbn.isBrazilian
      ? [this.brasilApi, this.openLibrary]
      : [this.openLibrary];
    let unavailable = false;
    let incomplete: BookCandidate | undefined;
    for (const source of sources) {
      const result = await source.findByIsbn(isbn);
      if (result.isFailure) unavailable = true;
      else if (result.instance && isComplete(result.instance)) return result;
      else if (result.instance) incomplete ??= result.instance;
    }
    // A failure is never cached, so an outage must not be answered as a (cacheable) incomplete candidate.
    if (unavailable)
      return Result.fail(CatalogErrors.CATALOG_SOURCE_UNAVAILABLE);
    // Every source answered: an incomplete candidate beats a miss, the import then refuses it with EXTERNAL_BOOK_INCOMPLETE.
    return Result.ok(incomplete ?? null);
  }

  findByExternalId(ref: ExternalRef): Promise<Result<BookCandidate | null>> {
    return ref.provider === ExternalProvider.BRASIL_API
      ? this.brasilApi.findByExternalId(ref)
      : this.openLibrary.findByExternalId(ref);
  }
}
