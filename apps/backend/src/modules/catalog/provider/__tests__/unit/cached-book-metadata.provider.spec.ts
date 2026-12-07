import {
  BookCandidate,
  CatalogErrors,
  EXTERNAL_CACHE_MAX_ENTRIES,
  EXTERNAL_CACHE_TTL_MS,
  ExternalProvider,
  Isbn,
} from '@literaclubs/catalog';
import { Result } from '@literaclubs/shared';
import { CachedBookMetadata } from '../../cached-book-metadata.provider';
import { BrasilApiBookMetadata } from '../../brasil-api-book-metadata.provider';
import { ChainedBookMetadata } from '../../chained-book-metadata.provider';
import { OpenLibraryBookMetadata } from '../../open-library-book-metadata.provider';

const candidate: BookCandidate = {
  source: { provider: ExternalProvider.OPEN_LIBRARY, externalId: 'OL1M' },
  work: { title: 'Dom Casmurro', authors: ['Machado de Assis'] },
  edition: { title: 'Dom Casmurro' },
};
const isbn = Isbn.tryCreate('9788535902778').instance;

class FakeChain {
  searches: string[] = [];
  isbnCalls = 0;
  externalCalls = 0;
  searchAnswer: Result<BookCandidate[]> = Result.ok([candidate]);
  isbnAnswer: Result<BookCandidate | null> = Result.ok(null);

  search(query: string): Promise<Result<BookCandidate[]>> {
    this.searches.push(query);
    return Promise.resolve(this.searchAnswer);
  }
  findByIsbn(): Promise<Result<BookCandidate | null>> {
    this.isbnCalls += 1;
    return Promise.resolve(this.isbnAnswer);
  }
  findByExternalId(): Promise<Result<BookCandidate | null>> {
    this.externalCalls += 1;
    return Promise.resolve(Result.ok(candidate));
  }
}

describe('CachedBookMetadata', () => {
  let chain: FakeChain;
  let cached: CachedBookMetadata;

  beforeEach(() => {
    jest.useFakeTimers();
    chain = new FakeChain();
    cached = new CachedBookMetadata(chain as unknown as ChainedBookMetadata);
  });
  afterEach(() => jest.useRealTimers());

  test('an incomplete candidate with the other source down is a failure and is not cached', async () => {
    let brasilCalls = 0;
    const brasil = {
      findByIsbn: () => {
        brasilCalls += 1;
        return Promise.resolve(
          Result.ok({ ...candidate, work: { title: 'T', authors: [] } }),
        );
      },
    };
    const openLibrary = {
      findByIsbn: () =>
        Promise.resolve(Result.fail(CatalogErrors.CATALOG_SOURCE_UNAVAILABLE)),
    };
    const real = new ChainedBookMetadata(
      openLibrary as unknown as OpenLibraryBookMetadata,
      brasil as unknown as BrasilApiBookMetadata,
    );
    const wrapped = new CachedBookMetadata(real);

    const first = await wrapped.findByIsbn(isbn);
    await wrapped.findByIsbn(isbn);

    expect(first.errors).toEqual([CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]);
    expect(brasilCalls).toBe(2);
  });

  test('a second identical search within 10 minutes does not call the chain', async () => {
    await cached.search('dom casmurro', 20);
    jest.advanceTimersByTime(EXTERNAL_CACHE_TTL_MS - 1);
    const again = await cached.search('dom casmurro', 20);
    expect(chain.searches).toHaveLength(1);
    expect(again.instance).toEqual([candidate]);
  });

  test('after 10 minutes the chain is called again', async () => {
    await cached.search('dom casmurro', 20);
    jest.advanceTimersByTime(600_001);
    await cached.search('dom casmurro', 20);
    expect(chain.searches).toHaveLength(2);
  });

  test('" Dom Casmurro " and "dom casmurro" share an entry, a different limit does not', async () => {
    await cached.search(' Dom Casmurro ', 20);
    await cached.search('dom casmurro', 20);
    expect(chain.searches).toHaveLength(1);
    await cached.search('dom casmurro', 10);
    expect(chain.searches).toHaveLength(2);
  });

  test('failures are not cached', async () => {
    chain.searchAnswer = Result.fail(CatalogErrors.CATALOG_SOURCE_UNAVAILABLE);
    chain.isbnAnswer = Result.fail(CatalogErrors.CATALOG_SOURCE_UNAVAILABLE);
    await cached.search('dom casmurro', 20);
    await cached.search('dom casmurro', 20);
    await cached.findByIsbn(isbn);
    await cached.findByIsbn(isbn);
    expect(chain.searches).toHaveLength(2);
    expect(chain.isbnCalls).toBe(2);
    chain.searchAnswer = Result.ok([candidate]);
    expect((await cached.search('dom casmurro', 20)).instance).toEqual([
      candidate,
    ]);
  });

  test('findByIsbn null is cached; findByExternalId is never cached', async () => {
    const first = await cached.findByIsbn(isbn);
    const second = await cached.findByIsbn(isbn);
    expect(first.instance).toBeNull();
    expect(second.instance).toBeNull();
    expect(chain.isbnCalls).toBe(1);

    const ref = candidate.source;
    await cached.findByExternalId(ref);
    await cached.findByExternalId(ref);
    expect(chain.externalCalls).toBe(2);
  });

  test('the 501st entry evicts the oldest', async () => {
    for (let index = 0; index < EXTERNAL_CACHE_MAX_ENTRIES; index += 1) {
      await cached.search(`query ${index}`, 20);
    }
    expect(chain.searches).toHaveLength(EXTERNAL_CACHE_MAX_ENTRIES);

    await cached.search('one more', 20);
    await cached.search('query 1', 20); // still kept
    expect(chain.searches).toHaveLength(EXTERNAL_CACHE_MAX_ENTRIES + 1);

    await cached.search('query 0', 20); // evicted
    expect(chain.searches).toHaveLength(EXTERNAL_CACHE_MAX_ENTRIES + 2);
  });
});
