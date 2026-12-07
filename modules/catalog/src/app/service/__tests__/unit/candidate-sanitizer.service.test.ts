import { BookCandidate } from '../../../../edition';
import { ExternalProvider } from '../../../../record';
import { CandidateSanitizer } from '../../candidate-sanitizer.service';

type Overrides = { work?: Partial<BookCandidate['work']>; edition?: Partial<BookCandidate['edition']> };

function candidate(overrides: Overrides = {}): BookCandidate {
  return {
    source: { provider: ExternalProvider.OPEN_LIBRARY, externalId: 'OL1M' },
    work: { title: 'Dom Casmurro', authors: ['Machado de Assis'], ...overrides.work },
    edition: { title: '', ...overrides.edition },
  };
}

describe('CandidateSanitizer', () => {
  test('drops bad optional fields and keeps the book', () => {
    const result = CandidateSanitizer.sanitize(
      candidate({
        edition: {
          isbn10: '0306406153',
          pageCount: 0,
          publishedOn: 'March 2019',
          language: 'mul',
          coverUrl: 'http://x/y.jpg',
          publisher: ' ',
        },
      }),
    );
    expect(result.instance.edition).toEqual({ title: 'Dom Casmurro' }); // title copied from the work
    expect(result.instance.source).toEqual({ provider: 'open_library', externalId: 'OL1M' });
  });

  test('keeps good optional fields', () => {
    const result = CandidateSanitizer.sanitize(
      candidate({
        work: { originalLanguage: 'pt', externalWorkId: 'OL1W' },
        edition: {
          title: 'Dom Casmurro',
          subtitle: 'Romance',
          publisher: ' Penguin ',
          pageCount: 256,
          language: 'pt',
          publishedOn: '2019-03',
          coverUrl: 'https://x/y.jpg',
          format: 'ebook' as BookCandidate['edition']['format'],
        },
      }),
    ).instance;
    expect(result.work).toEqual({
      title: 'Dom Casmurro',
      authors: ['Machado de Assis'],
      originalLanguage: 'pt',
      externalWorkId: 'OL1W',
    });
    expect(result.edition).toEqual({
      title: 'Dom Casmurro',
      subtitle: 'Romance',
      publisherName: 'Penguin',
      pageCount: 256,
      language: 'pt',
      publishedOn: '2019-03',
      coverUrl: 'https://x/y.jpg',
      format: 'ebook',
    });
  });

  test('keeps isbn13 and drops a disagreeing isbn10', () =>
    expect(
      CandidateSanitizer.sanitize(candidate({ edition: { isbn13: '9780306406157', isbn10: '8535902775' } })).instance
        .edition,
    ).toEqual({ title: 'Dom Casmurro', isbn13: '9780306406157' }));

  test('keeps two isbns that agree', () =>
    expect(
      CandidateSanitizer.sanitize(candidate({ edition: { isbn13: '978-0-306-40615-7', isbn10: '0306406152' } }))
        .instance.edition,
    ).toEqual({ title: 'Dom Casmurro', isbn13: '9780306406157', isbn10: '0306406152' }));

  test('fills isbn13 from a lone valid isbn10', () =>
    expect(CandidateSanitizer.sanitize(candidate({ edition: { isbn10: '0306406152' } })).instance.edition).toEqual({
      title: 'Dom Casmurro',
      isbn10: '0306406152',
      isbn13: '9780306406157',
    }));

  test('uses a valid isbn10 when the isbn13 is invalid', () =>
    expect(
      CandidateSanitizer.sanitize(candidate({ edition: { isbn13: '9780306406158', isbn10: '0306406152' } })).instance
        .edition,
    ).toEqual({ title: 'Dom Casmurro', isbn10: '0306406152', isbn13: '9780306406157' }));

  test('dedupes authors by normalized name and drops over-long names', () => {
    const result = CandidateSanitizer.sanitize(
      candidate({
        work: { authors: ['Assis, Machado de', 'Machado de Assis', ' ', 'x'.repeat(201), 'Outro'] },
      }),
    );
    expect(result.instance.work.authors).toEqual(['Assis, Machado de', 'Outro']);
  });

  test('keeps a Cyrillic author', () =>
    expect(
      CandidateSanitizer.sanitize(candidate({ work: { authors: ['Фёдор Достоевский'] } })).instance.work.authors,
    ).toEqual(['Фёдор Достоевский']));

  test('keeps at most 20 authors', () => {
    const authors = Array.from({ length: 25 }, (_, i) => `Autor ${String.fromCharCode(97 + i)}`);
    expect(CandidateSanitizer.sanitize(candidate({ work: { authors } })).instance.work.authors).toHaveLength(20);
  });

  test('drops an invalid original language and a blank work id', () => {
    const work = CandidateSanitizer.sanitize(candidate({ work: { originalLanguage: 'mul', externalWorkId: ' ' } }))
      .instance.work;
    expect(work).toEqual({ title: 'Dom Casmurro', authors: ['Machado de Assis'] });
  });

  test('an edition title that is too long falls back to the work title', () =>
    expect(CandidateSanitizer.sanitize(candidate({ edition: { title: 'x'.repeat(501) } })).instance.edition.title).toBe(
      'Dom Casmurro',
    ));

  test.each([
    ['no title', { work: { title: ' ' } }],
    ['a title that is too long', { work: { title: 'x'.repeat(501) } }],
    ['no authors', { work: { authors: [] } }],
    ['only blank authors', { work: { authors: [' ', ''] } }],
  ])('%s → EXTERNAL_BOOK_INCOMPLETE', (_name, overrides) =>
    expect(CandidateSanitizer.sanitize(candidate(overrides)).errors).toEqual(['EXTERNAL_BOOK_INCOMPLETE']),
  );

  test('a source without a usable id → EXTERNAL_BOOK_INCOMPLETE', () => {
    const bad = { ...candidate(), source: { provider: ExternalProvider.OPEN_LIBRARY, externalId: ' ' } };
    expect(CandidateSanitizer.sanitize(bad).errors).toEqual(['EXTERNAL_BOOK_INCOMPLETE']);
  });
});
