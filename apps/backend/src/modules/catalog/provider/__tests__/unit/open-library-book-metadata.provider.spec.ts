import { Logger } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { CatalogErrors, ExternalProvider, Isbn } from '@literaclubs/catalog';
import { OpenLibraryBookMetadata } from '../../open-library-book-metadata.provider';

const FIXTURES = join(__dirname, '..', 'fixtures', 'open-library');

function fixture(name: string): Record<string, unknown> {
  return JSON.parse(
    readFileSync(join(FIXTURES, `${name}.json`), 'utf8'),
  ) as Record<string, unknown>;
}

type Routes = Record<string, unknown>;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function stubFetch(routes: Routes): jest.SpyInstance {
  return jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation((input: RequestInfo | URL) => {
      const url = new URL(
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.href
            : input.url,
      );
      const key = url.pathname;
      if (!(key in routes)) return Promise.resolve(jsonResponse({}, 404));
      return Promise.resolve(jsonResponse(routes[key]));
    });
}

const baseRoutes = (): Routes => ({
  '/search.json': fixture('search-dom-casmurro'),
  '/books/OL8265063M.json': fixture('edition-OL8265063M'),
  '/works/OL1003040W.json': fixture('work-OL1003040W'),
  '/authors/OL93286A.json': fixture('author-OL93286A'),
  '/isbn/9780140449136.json': fixture('isbn-9780140449136'),
  '/works/OL166894W.json': fixture('work-OL166894W'),
  '/authors/OL22242A.json': fixture('author-OL22242A'),
});

function build(env: Record<string, string> = {}): OpenLibraryBookMetadata {
  const config = { get: (key: string) => env[key] } as unknown as ConfigService;
  return new OpenLibraryBookMetadata(config);
}

const ref = (externalId: string) => ({
  provider: ExternalProvider.OPEN_LIBRARY,
  externalId,
});

describe('OpenLibraryBookMetadata', () => {
  beforeEach(() => {
    // Failure paths log a warning; keep the test output pristine.
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  describe('search', () => {
    test('maps one candidate per work, with the representative edition as externalId', async () => {
      stubFetch(baseRoutes());
      const result = await build().search('dom casmurro', 20);

      expect(result.isOk).toBe(true);
      const first = result.instance[0];
      expect(first.source).toEqual({
        provider: 'open_library',
        externalId: 'OL8265063M',
      });
      expect(first.work).toMatchObject({
        title: 'Dom Casmurro',
        authors: ['Machado de Assis'],
        externalWorkId: 'OL1003040W',
      });
      expect(first.edition).toMatchObject({
        pageCount: 269,
        publishedOn: '1899',
        coverUrl: 'https://covers.openlibrary.org/b/id/647501-M.jpg',
      });
    });

    test('asks for the fields list and the limit', async () => {
      const spy = stubFetch(baseRoutes());
      await build().search('dom casmurro', 20);

      const url = new URL(String(spy.mock.calls[0][0]));
      expect(url.searchParams.get('q')).toBe('dom casmurro');
      expect(url.searchParams.get('limit')).toBe('20');
      expect(url.searchParams.get('fields')).toContain('cover_edition_key');
    });

    test('a row without cover_edition_key takes the first edition with an ISBN-13', async () => {
      stubFetch(baseRoutes());
      const result = await build().search('dom casmurro', 20);

      const second = result.instance[1];
      expect(second.source.externalId).toBe('OL48307022M');
      expect(second.edition.isbn13).toBe('9798683678777');
    });

    test('a row without cover_edition_key or ISBN takes the first edition', async () => {
      stubFetch(baseRoutes());
      const result = await build().search('dom casmurro', 20);

      expect(result.instance[2].source.externalId).toBe('OL58814440M');
      expect(result.instance[2].edition.isbn13).toBeUndefined();
    });

    test('a row with no edition at all is skipped', async () => {
      const search = fixture('search-dom-casmurro');
      const docs = search.docs as Record<string, unknown>[];
      const noEdition = {
        key: '/works/OL1W',
        title: 'Orphan',
        author_name: ['Nobody'],
        editions: { numFound: 0, docs: [] },
      };
      stubFetch({
        ...baseRoutes(),
        '/search.json': { ...search, docs: [noEdition, ...docs] },
      });

      const result = await build().search('dom casmurro', 20);

      expect(result.instance).toHaveLength(docs.length);
      expect(
        result.instance.some((candidate) => candidate.work.title === 'Orphan'),
      ).toBe(false);
    });
  });

  describe('findByExternalId', () => {
    test('reads edition, work and authors', async () => {
      stubFetch(baseRoutes());
      const result = await build().findByExternalId(ref('OL8265063M'));

      expect(result.isOk).toBe(true);
      expect(result.instance).toMatchObject({
        source: { provider: 'open_library', externalId: 'OL8265063M' },
        work: {
          title: 'Dom Casmurro',
          authors: ['Machado de Assis'],
          externalWorkId: 'OL1003040W',
        },
        edition: {
          isbn13: '9780850515039',
          isbn10: '0850515033',
          publisher: 'Luso-Brazilian Books',
          pageCount: 176,
          language: 'pt',
          publishedOn: '2005',
          format: 'physical',
          coverUrl: 'https://covers.openlibrary.org/b/id/647501-L.jpg',
        },
      });
    });

    test('dirty edition: pages 0 absent, "March 2019" becomes "2019", mul dropped, isbn_10 passed through as is', async () => {
      const routes = {
        ...baseRoutes(),
        '/books/OL8265063M.json': fixture('edition-dirty'),
      };
      stubFetch(routes);

      const result = await build().findByExternalId(ref('OL8265063M'));

      expect(result.isOk).toBe(true);
      expect(result.instance?.edition.pageCount).toBeUndefined();
      expect(result.instance?.edition.publishedOn).toBe('2019');
      expect(result.instance?.edition.language).toBeUndefined();
      expect(result.instance?.edition.isbn10).toBe('0306406153');
    });

    test('an edition with only isbn_10 gets its isbn13 converted from it', async () => {
      const { isbn_13: _removed, ...isbn10Only } =
        fixture('edition-OL8265063M');
      stubFetch({ ...baseRoutes(), '/books/OL8265063M.json': isbn10Only });

      const result = await build().findByExternalId(ref('OL8265063M'));

      expect(result.instance?.edition.isbn10).toBe('0850515033');
      expect(result.instance?.edition.isbn13).toBe('9780850515039');
    });

    test.each(['abc', '/books/OL1M', 'OL1W'])(
      'a malformed external id %s answers ok(null) without calling fetch',
      async (id) => {
        const spy = stubFetch(baseRoutes());

        const result = await build().findByExternalId(ref(id));

        expect(result.isOk).toBe(true);
        expect(result.instance).toBeNull();
        expect(spy).not.toHaveBeenCalled();
      },
    );

    test('a ref of another provider answers ok(null) without calling fetch', async () => {
      const spy = stubFetch(baseRoutes());

      const result = await build().findByExternalId({
        provider: ExternalProvider.BRASIL_API,
        externalId: 'OL8265063M',
      });

      expect(result.instance).toBeNull();
      expect(spy).not.toHaveBeenCalled();
    });
  });

  describe('findByIsbn', () => {
    test('reads /isbn/{isbn13}.json and converts isbn_10 only records', async () => {
      const spy = stubFetch(baseRoutes());
      const isbn = Isbn.tryCreate('9780140449136').instance;

      const result = await build().findByIsbn(isbn);

      expect(String(spy.mock.calls[0][0])).toBe(
        'https://openlibrary.org/isbn/9780140449136.json',
      );
      expect(result.instance).toMatchObject({
        source: { provider: 'open_library', externalId: 'OL23140636M' },
        work: { externalWorkId: 'OL166894W' },
        edition: {
          isbn13: '9780140449136',
          isbn10: '0140449132',
          language: 'en',
          publishedOn: '2003',
          publisher: 'Penguin',
        },
      });
      expect(result.instance?.work.authors).toHaveLength(1);
    });

    test('stores the queried ISBN-13 when the edition lists several', async () => {
      stubFetch({
        ...baseRoutes(),
        '/isbn/9780140449136.json': {
          ...fixture('isbn-9780140449136'),
          isbn_13: ['9781234567897', '9780140449136'],
        },
      });

      const result = await build().findByIsbn(
        Isbn.tryCreate('9780140449136').instance,
      );

      expect(result.instance?.edition.isbn13).toBe('9780140449136');
    });

    test('404 answers ok(null)', async () => {
      stubFetch({});
      const result = await build().findByIsbn(
        Isbn.tryCreate('9780140449136').instance,
      );

      expect(result.isOk).toBe(true);
      expect(result.instance).toBeNull();
    });
  });

  describe('failures', () => {
    test('a 404 on the edition answers ok(null)', async () => {
      stubFetch({});
      const result = await build().findByExternalId(ref('OL8265063M'));

      expect(result.isOk).toBe(true);
      expect(result.instance).toBeNull();
    });

    test('a timeout answers CATALOG_SOURCE_UNAVAILABLE', async () => {
      jest
        .spyOn(globalThis, 'fetch')
        .mockRejectedValue(new DOMException('timed out', 'TimeoutError'));

      const result = await build().search('dom casmurro', 20);

      expect(result.errors).toEqual([CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]);
    });

    test('a 500 answers CATALOG_SOURCE_UNAVAILABLE', async () => {
      jest.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({}, 500));

      const result = await build().findByExternalId(ref('OL8265063M'));

      expect(result.errors).toEqual([CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]);
    });

    test('a body that is not JSON answers CATALOG_SOURCE_UNAVAILABLE', async () => {
      jest
        .spyOn(globalThis, 'fetch')
        .mockResolvedValue(new Response('<html>', { status: 200 }));

      const result = await build().search('dom casmurro', 20);

      expect(result.errors).toEqual([CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]);
    });
  });

  describe('User-Agent', () => {
    function sentHeaders(spy: jest.SpyInstance): Record<string, string> {
      return (spy.mock.calls[0][1] as { headers: Record<string, string> })
        .headers;
    }

    test('sends the contact when OPEN_LIBRARY_CONTACT is set', async () => {
      const spy = stubFetch(baseRoutes());
      await build({ OPEN_LIBRARY_CONTACT: 'dev@example.com' }).search(
        'dom casmurro',
        20,
      );

      expect(sentHeaders(spy)['User-Agent']).toBe(
        'LiteraClubs/1.0 (dev@example.com)',
      );
      expect(sentHeaders(spy).Accept).toBe('application/json');
    });

    test('sends only the app name when the contact is not set', async () => {
      const spy = stubFetch(baseRoutes());
      await build().search('dom casmurro', 20);

      expect(sentHeaders(spy)['User-Agent']).toBe('LiteraClubs/1.0');
    });
  });
});
