import { Logger } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CatalogErrors, ExternalProvider, Isbn } from '@literaclubs/catalog';
import { BrasilApiBookMetadata } from '../../brasil-api-book-metadata.provider';

const FIXTURES = join(__dirname, '..', 'fixtures', 'brasil-api');

function fixture(name: string): Record<string, unknown> {
  return JSON.parse(
    readFileSync(join(FIXTURES, `${name}.json`), 'utf8'),
  ) as Record<string, unknown>;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const isbn = (raw: string): Isbn => Isbn.tryCreate(raw).instance;

describe('BrasilApiBookMetadata', () => {
  beforeEach(() => {
    // Failure paths log a warning; keep the test output pristine.
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  test('maps a recorded answer to a candidate keyed by the ISBN-13', async () => {
    const spy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse(fixture('isbn-9788535914849')));

    const result = await new BrasilApiBookMetadata().findByIsbn(
      isbn('9788535914849'),
    );

    expect(String(spy.mock.calls[0][0])).toBe(
      'https://brasilapi.com.br/api/isbn/v1/9788535914849',
    );
    expect(result.instance).toEqual({
      source: { provider: 'brasil_api', externalId: '9788535914849' },
      work: {
        title: '1984',
        authors: ['George Orwell', 'Alexandre Hubner', 'Heloisa Jahn'],
      },
      edition: {
        title: '1984',
        subtitle: undefined,
        isbn13: '9788535914849',
        publisher: 'Companhia das Letras',
        pageCount: 416,
        publishedOn: '2009',
        format: 'physical',
        coverUrl: undefined,
      },
    });
  });

  test('a recorded answer with page_count 0 and no year leaves both absent; DIGITAL is ebook', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse(fixture('isbn-9788535902778')));

    const result = await new BrasilApiBookMetadata().findByIsbn(
      isbn('9788535902778'),
    );

    expect(result.instance?.source.externalId).toBe('9788535902778');
    expect(result.instance?.edition.pageCount).toBeUndefined();
    expect(result.instance?.edition.publishedOn).toBeUndefined();
    expect(result.instance?.edition.format).toBe('ebook');
  });

  test('page_count 0 stays absent when the other fields are filled (in-test copy)', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        jsonResponse({ ...fixture('isbn-9788535914849'), page_count: 0 }),
      );

    const result = await new BrasilApiBookMetadata().findByIsbn(
      isbn('9788535914849'),
    );

    expect(result.instance?.edition.pageCount).toBeUndefined();
    expect(result.instance?.edition.publishedOn).toBe('2009');
  });

  test.each([404, 400])('a %s answers ok(null)', async (status) => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse({ type: 'not_found' }, status));

    const result = await new BrasilApiBookMetadata().findByIsbn(
      isbn('9788535902778'),
    );

    expect(result.isOk).toBe(true);
    expect(result.instance).toBeNull();
  });

  test('a 5xx answers CATALOG_SOURCE_UNAVAILABLE', async () => {
    jest.spyOn(globalThis, 'fetch').mockResolvedValue(jsonResponse({}, 503));

    const result = await new BrasilApiBookMetadata().findByIsbn(
      isbn('9788535902778'),
    );

    expect(result.errors).toEqual([CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]);
  });

  test('a timeout answers CATALOG_SOURCE_UNAVAILABLE', async () => {
    jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new DOMException('timed out', 'TimeoutError'));

    const result = await new BrasilApiBookMetadata().findByIsbn(
      isbn('9788535902778'),
    );

    expect(result.errors).toEqual([CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]);
  });

  test('a non-Brazilian ISBN never calls fetch', async () => {
    const spy = jest.spyOn(globalThis, 'fetch');

    const result = await new BrasilApiBookMetadata().findByIsbn(
      isbn('9780306406157'),
    );

    expect(result.instance).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });

  test('search answers an empty list without calling fetch', async () => {
    const spy = jest.spyOn(globalThis, 'fetch');

    const result = await new BrasilApiBookMetadata().search();

    expect(result.instance).toEqual([]);
    expect(spy).not.toHaveBeenCalled();
  });

  test('findByExternalId reads a brasil_api id as an ISBN and ignores other providers', async () => {
    const spy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(jsonResponse(fixture('isbn-9788535914849')));
    const adapter = new BrasilApiBookMetadata();

    const found = await adapter.findByExternalId({
      provider: ExternalProvider.BRASIL_API,
      externalId: '9788535914849',
    });
    const other = await adapter.findByExternalId({
      provider: ExternalProvider.OPEN_LIBRARY,
      externalId: 'OL8265063M',
    });

    expect(found.instance?.work.title).toBe('1984');
    expect(other.instance).toBeNull();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
