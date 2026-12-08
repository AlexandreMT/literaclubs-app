import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  addManualBook,
  fetchWorkEditions,
  importByIsbn,
  importCandidate,
  searchCatalog,
} from '../../data/catalog-api.client';

vi.mock('@/shared/session/session', () => ({ getSessionToken: async (): Promise<string> => 'session-token' }));

const API_URL = 'http://api.test/api/v1';
const fetchMock = vi.fn<typeof fetch>();

function respond(status: number, body: unknown): void {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

function lastRequest(): { url: string; init: RequestInit } {
  const [url, init] = fetchMock.mock.lastCall ?? [];
  return { url: String(url), init: init ?? {} };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('API_URL', API_URL);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('searchCatalog', () => {
  test('encodes the query and returns valid search results', async () => {
    const payload = {
      rows: [
        {
          origin: 'catalog' as const,
          workId: 'w-1',
          title: 'Dom Casmurro',
          authors: ['Machado de Assis'],
          year: 1899,
          unreviewed: false,
        },
        {
          origin: 'external' as const,
          external: { provider: 'open_library' as const, externalId: 'OL8265063M' },
          title: 'Memórias Póstumas de Brás Cubas',
          authors: ['Machado de Assis'],
          coverUrl: 'https://covers.example/bras.jpg',
          pageCount: 240,
          unreviewed: false,
        },
      ],
      externalUnavailable: false,
    };
    respond(200, payload);

    expect(await searchCatalog('dom casmurro & cia')).toEqual({ ok: true, data: payload });
    const { url, init } = lastRequest();
    expect(url).toBe(`${API_URL}/catalog/search?q=dom%20casmurro%20%26%20cia`);
    expect(init.method).toBeUndefined();
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer session-token');
  });

  test('maps an invalid response body to DEFAULT_API_ERROR', async () => {
    respond(200, {
      rows: [{ origin: 'unknown', title: 'Bad', authors: [], unreviewed: false }],
      externalUnavailable: false,
    });

    expect(await searchCatalog('dom')).toEqual({
      ok: false,
      status: 200,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });
  });

  test('preserves backend error codes', async () => {
    respond(400, { message: ['SEARCH_QUERY_TOO_SHORT'] });

    expect(await searchCatalog('ab')).toEqual({
      ok: false,
      status: 400,
      errors: ['SEARCH_QUERY_TOO_SHORT'],
      details: [],
    });
  });
});

describe('importCandidate', () => {
  test('posts provider and externalId and returns the imported book', async () => {
    const imported = { workId: 'w-1', editionId: 'e-1', created: true };
    respond(201, imported);

    const body = { provider: 'open_library', externalId: 'OL8265063M' };
    expect(await importCandidate(body)).toEqual({ ok: true, data: imported });

    const { url, init } = lastRequest();
    expect(url).toBe(`${API_URL}/catalog/imports`);
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(String(init.body))).toEqual(body);
  });

  test('maps an invalid response body to DEFAULT_API_ERROR', async () => {
    respond(201, { workId: 'w-1', editionId: 'e-1' });

    expect(await importCandidate({ provider: 'open_library', externalId: 'OL8265063M' })).toEqual({
      ok: false,
      status: 201,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });
  });
});

describe('importByIsbn', () => {
  test('posts the ISBN and returns the imported book', async () => {
    const imported = { workId: 'w-1', editionId: 'e-1', created: false };
    respond(200, imported);

    expect(await importByIsbn('978-85-359-0277-8')).toEqual({ ok: true, data: imported });

    const { url, init } = lastRequest();
    expect(url).toBe(`${API_URL}/catalog/imports/isbn`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ isbn: '978-85-359-0277-8' });
  });

  test('maps an invalid response body to DEFAULT_API_ERROR', async () => {
    respond(200, null);

    expect(await importByIsbn('9788535902778')).toEqual({
      ok: false,
      status: 200,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });
  });
});

describe('addManualBook', () => {
  test('posts manual book data and returns the imported book', async () => {
    const imported = { workId: 'w-2', editionId: 'e-2', created: true };
    respond(201, imported);

    const body = {
      title: 'Grande Sertão: Veredas',
      authors: ['João Guimarães Rosa'],
      pageCount: 608,
      isbn: '9788535931983',
    };
    expect(await addManualBook(body)).toEqual({ ok: true, data: imported });

    const { url, init } = lastRequest();
    expect(url).toBe(`${API_URL}/catalog/books`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual(body);
  });

  test('maps an invalid response body to DEFAULT_API_ERROR', async () => {
    respond(201, { workId: 123, editionId: 'e-2', created: true });

    expect(await addManualBook({ title: 'Livro', authors: ['Autora'] })).toEqual({
      ok: false,
      status: 201,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });
  });
});

describe('fetchWorkEditions', () => {
  test('encodes workId and returns valid edition summaries', async () => {
    const editions = [
      {
        editionId: 'e-1',
        workId: 'work/1 2',
        title: 'Dom Casmurro',
        subtitle: 'Edição comentada',
        isbn13: '9788535902778',
        publisherName: 'Companhia das Letras',
        pageCount: 256,
        format: 'physical' as const,
        language: 'pt',
        publishedOn: '2019-03',
        coverUrl: 'https://covers.example/dom.jpg',
        isDefault: true,
        unreviewed: false,
      },
    ];
    respond(200, editions);

    expect(await fetchWorkEditions('work/1 2')).toEqual({ ok: true, data: editions });

    const { url, init } = lastRequest();
    expect(url).toBe(`${API_URL}/catalog/works/work%2F1%202/editions`);
    expect(init.method).toBeUndefined();
  });

  test('maps an invalid response body to DEFAULT_API_ERROR', async () => {
    respond(200, [
      {
        editionId: 'e-1',
        workId: 'w-1',
        title: 'Dom Casmurro',
        format: 'hardcover',
        isDefault: true,
        unreviewed: false,
      },
    ]);

    expect(await fetchWorkEditions('w-1')).toEqual({
      ok: false,
      status: 200,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });
  });
});
