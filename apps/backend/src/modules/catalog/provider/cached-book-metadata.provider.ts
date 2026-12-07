import { Injectable } from '@nestjs/common';
import {
  BookCandidate,
  BookMetadataProvider,
  EXTERNAL_CACHE_MAX_ENTRIES,
  EXTERNAL_CACHE_TTL_MS,
  ExternalRef,
  Isbn,
} from '@literaclubs/catalog';
import { Result } from '@literaclubs/shared';
import { ChainedBookMetadata } from './chained-book-metadata.provider';

type Entry = { value: unknown; expiresAt: number };

/**
 * Keeps successful search and ISBN answers (a miss included) for a few minutes so repeated typing does not hit the
 * sources. Failures are never kept; `findByExternalId` always goes to the source because an import must re-read it.
 */
@Injectable()
export class CachedBookMetadata implements BookMetadataProvider {
  // A Map iterates in insertion order, so its first key is the oldest entry.
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly chain: ChainedBookMetadata) {}

  search(query: string, limit: number): Promise<Result<BookCandidate[]>> {
    return this.remember(`search:${limit}:${query.trim().toLowerCase()}`, () =>
      this.chain.search(query, limit),
    );
  }

  findByIsbn(isbn: Isbn): Promise<Result<BookCandidate | null>> {
    return this.remember(`isbn:${isbn.isbn13}`, () =>
      this.chain.findByIsbn(isbn),
    );
  }

  findByExternalId(ref: ExternalRef): Promise<Result<BookCandidate | null>> {
    return this.chain.findByExternalId(ref);
  }

  private async remember<T>(
    key: string,
    load: () => Promise<Result<T>>,
  ): Promise<Result<T>> {
    const kept = this.entries.get(key);
    if (kept !== undefined) {
      if (Date.now() < kept.expiresAt) return Result.ok(kept.value as T);
      this.entries.delete(key);
    }
    const result = await load();
    if (result.isFailure) return result;
    this.entries.delete(key);
    while (this.entries.size >= EXTERNAL_CACHE_MAX_ENTRIES) {
      const oldest = this.entries.keys().next();
      if (oldest.done) break;
      this.entries.delete(oldest.value);
    }
    this.entries.set(key, {
      value: result.instance,
      expiresAt: Date.now() + EXTERNAL_CACHE_TTL_MS,
    });
    return result;
  }
}
