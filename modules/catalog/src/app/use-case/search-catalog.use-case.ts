import { Result, UseCase } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import {
  CATALOG_SOURCE_TIMEOUT_MS,
  SEARCH_OWN_LIMIT,
  SEARCH_QUERY_MIN_LENGTH,
  SEARCH_TOTAL_LIMIT,
} from '../../catalog.constant';
import { BookCandidate, BookMetadataProvider, Isbn } from '../../edition';
import { CatalogTextNormalizer } from '../../record';
import { CatalogSearchDTO, OwnSearchHitDTO } from '../dto';
import { CatalogSearchQuery } from '../provider';
import { SearchResultMerger } from '../service';

export interface SearchCatalogInput {
  query: string;
}

export type SearchCatalogOutput = CatalogSearchDTO;

/** Searches the catalog and the external source at once; a book found by both shows once, as a catalog row. */
export class SearchCatalog implements UseCase<SearchCatalogInput, SearchCatalogOutput> {
  constructor(
    private readonly own: CatalogSearchQuery,
    private readonly source: BookMetadataProvider,
  ) {}

  async execute(input: SearchCatalogInput): Promise<Result<SearchCatalogOutput>> {
    const query = input.query.trim();
    if (query.length < SEARCH_QUERY_MIN_LENGTH) return Result.fail(CatalogErrors.SEARCH_QUERY_TOO_SHORT);

    const isbn = Isbn.tryCreate(query);
    const [own, external] = isbn.isFailure ? await this.searchByText(query) : await this.searchByIsbn(isbn.instance);
    if (own.isFailure) return Result.fail(own.errors!);

    const candidates = external.isFailure ? [] : external.instance;
    return Result.ok({
      rows: SearchResultMerger.merge(own.instance, candidates, SEARCH_TOTAL_LIMIT),
      externalUnavailable: external.isFailure,
    });
  }

  private searchByIsbn(isbn: Isbn): Promise<[Result<OwnSearchHitDTO[]>, Result<BookCandidate[]>]> {
    return Promise.all([
      this.own.execute({ isbn13: isbn.isbn13, limit: SEARCH_OWN_LIMIT }),
      this.withDeadline(this.readSourceByIsbn(isbn)),
    ]);
  }

  private searchByText(query: string): Promise<[Result<OwnSearchHitDTO[]>, Result<BookCandidate[]>]> {
    return Promise.all([
      this.own.execute({
        titleText: CatalogTextNormalizer.title(query),
        nameText: CatalogTextNormalizer.personName(query),
        limit: SEARCH_OWN_LIMIT,
      }),
      this.withDeadline(this.source.search(query, SEARCH_TOTAL_LIMIT)),
    ]);
  }

  private async readSourceByIsbn(isbn: Isbn): Promise<Result<BookCandidate[]>> {
    const found = await this.source.findByIsbn(isbn);
    if (found.isFailure) return Result.fail(found.errors!);
    return Result.ok(found.instance === null ? [] : [found.instance]);
  }

  /** One overall limit for the external branch; on expiry the search answers without it (imports keep per-call limits). */
  private withDeadline<T>(pending: Promise<Result<T>>): Promise<Result<T>> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const expired = new Promise<Result<T>>((resolve) => {
      timer = setTimeout(
        () => resolve(Result.fail(CatalogErrors.CATALOG_SOURCE_UNAVAILABLE)),
        CATALOG_SOURCE_TIMEOUT_MS,
      );
    });
    return Promise.race([pending, expired]).finally(() => clearTimeout(timer));
  }
}
