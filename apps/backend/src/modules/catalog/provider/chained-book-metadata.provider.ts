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
    for (const source of sources) {
      const result = await source.findByIsbn(isbn);
      if (result.isOk && result.instance) return result;
      if (result.isFailure) unavailable = true;
    }
    return unavailable
      ? Result.fail(CatalogErrors.CATALOG_SOURCE_UNAVAILABLE)
      : Result.ok(null);
  }

  findByExternalId(ref: ExternalRef): Promise<Result<BookCandidate | null>> {
    return ref.provider === ExternalProvider.BRASIL_API
      ? this.brasilApi.findByExternalId(ref)
      : this.openLibrary.findByExternalId(ref);
  }
}
