import {
  BookCandidate,
  BookMetadataProvider,
  CatalogErrors,
  ExternalProvider,
  Isbn,
} from '@literaclubs/catalog';
import { Result } from '@literaclubs/shared';
import { BrasilApiBookMetadata } from '../../brasil-api-book-metadata.provider';
import { ChainedBookMetadata } from '../../chained-book-metadata.provider';
import { OpenLibraryBookMetadata } from '../../open-library-book-metadata.provider';

type Answer = 'hit' | 'incomplete' | 'null' | 'down';

const candidate = (provider: ExternalProvider): BookCandidate => ({
  source: { provider, externalId: 'x' },
  work: { title: 'T', authors: ['A'] },
  edition: { title: 'T' },
});

function fake(
  name: string,
  provider: ExternalProvider,
  answer: Answer,
  calls: string[],
): BookMetadataProvider {
  const reply = (): Result<BookCandidate | null> =>
    answer === 'hit'
      ? Result.ok(candidate(provider))
      : answer === 'incomplete'
        ? Result.ok({
            ...candidate(provider),
            work: { title: 'T', authors: [] },
          })
        : answer === 'null'
          ? Result.ok(null)
          : Result.fail(CatalogErrors.CATALOG_SOURCE_UNAVAILABLE);
  return {
    search: () => {
      calls.push(`${name}.search`);
      return Promise.resolve(Result.ok([candidate(provider)]));
    },
    findByIsbn: () => {
      calls.push(name);
      return Promise.resolve(reply());
    },
    findByExternalId: () => {
      calls.push(`${name}.externalId`);
      return Promise.resolve(reply());
    },
  };
}

function build(brasil: Answer, openLibrary: Answer) {
  const calls: string[] = [];
  const chain = new ChainedBookMetadata(
    fake(
      'openLibrary',
      ExternalProvider.OPEN_LIBRARY,
      openLibrary,
      calls,
    ) as OpenLibraryBookMetadata,
    fake(
      'brasil',
      ExternalProvider.BRASIL_API,
      brasil,
      calls,
    ) as BrasilApiBookMetadata,
  );
  return { chain, calls };
}

const brazilian = Isbn.tryCreate('9788535902778').instance;
const foreign = Isbn.tryCreate('9780306406157').instance;

describe('ChainedBookMetadata', () => {
  test('a Brazilian ISBN asks BrasilAPI first and stops there', async () => {
    const { chain, calls } = build('hit', 'hit');
    const result = await chain.findByIsbn(brazilian);

    expect(result.instance?.source.provider).toBe('brasil_api');
    expect(calls).toEqual(['brasil']);
  });

  test('BrasilAPI null falls through to Open Library', async () => {
    const { chain, calls } = build('null', 'hit');
    const result = await chain.findByIsbn(brazilian);

    expect(result.instance?.source.provider).toBe('open_library');
    expect(calls).toEqual(['brasil', 'openLibrary']);
  });

  test('BrasilAPI down falls through to Open Library', async () => {
    const { chain } = build('down', 'hit');
    const result = await chain.findByIsbn(brazilian);

    expect(result.isOk).toBe(true);
    expect(result.instance?.source.provider).toBe('open_library');
  });

  test('a foreign ISBN asks only Open Library', async () => {
    const { chain, calls } = build('hit', 'hit');
    await chain.findByIsbn(foreign);

    expect(calls).toEqual(['openLibrary']);
  });

  test('every source null answers ok(null)', async () => {
    const { chain } = build('null', 'null');
    const result = await chain.findByIsbn(brazilian);

    expect(result.isOk).toBe(true);
    expect(result.instance).toBeNull();
  });

  test('one source down and none found answers CATALOG_SOURCE_UNAVAILABLE', async () => {
    const { chain } = build('down', 'null');
    const result = await chain.findByIsbn(brazilian);

    expect(result.errors).toEqual([CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]);
  });

  test('search and open_library refs go straight to Open Library', async () => {
    const { chain, calls } = build('hit', 'hit');
    await chain.search('dom casmurro', 20);
    await chain.findByExternalId({
      provider: ExternalProvider.OPEN_LIBRARY,
      externalId: 'OL1M',
    });

    expect(calls).toEqual(['openLibrary.search', 'openLibrary.externalId']);
  });

  test('brasil_api refs go to BrasilAPI', async () => {
    const { chain, calls } = build('hit', 'hit');
    await chain.findByExternalId({
      provider: ExternalProvider.BRASIL_API,
      externalId: '9788535902778',
    });

    expect(calls).toEqual(['brasil.externalId']);
  });

  test('an incomplete BrasilAPI candidate falls through to a complete Open Library one', async () => {
    const { chain, calls } = build('incomplete', 'hit');
    const result = await chain.findByIsbn(brazilian);

    expect(result.instance?.source.provider).toBe('open_library');
    expect(calls).toEqual(['brasil', 'openLibrary']);
  });

  test('an incomplete candidate is answered when no source has a complete one', async () => {
    const { chain } = build('incomplete', 'null');
    const result = await chain.findByIsbn(brazilian);

    expect(result.isOk).toBe(true);
    expect(result.instance?.source.provider).toBe('brasil_api');
    expect(result.instance?.work.authors).toEqual([]);
  });

  test('an incomplete candidate with the other source down answers CATALOG_SOURCE_UNAVAILABLE', async () => {
    const { chain } = build('incomplete', 'down');
    const result = await chain.findByIsbn(brazilian);

    expect(result.isFailure).toBe(true);
    expect(result.errors).toEqual([CatalogErrors.CATALOG_SOURCE_UNAVAILABLE]);
  });

  test('a complete candidate wins even when the other source is down', async () => {
    const { chain } = build('down', 'hit');
    const result = await chain.findByIsbn(brazilian);

    expect(result.instance?.source.provider).toBe('open_library');
  });
});
