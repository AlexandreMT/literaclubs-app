import { Edition, EditionProps } from '../../edition.entity';

const WORK = '33333333-3333-4333-8333-333333333333';

function props(overrides: Partial<EditionProps> = {}): EditionProps {
  return {
    workId: WORK,
    title: 'O Alienista',
    reviewStatus: 'unreviewed',
    source: { provider: 'manual' },
    ...overrides,
  };
}

describe('Edition', () => {
  test('an ISBN-10 alone also fills the ISBN-13', () => {
    const edition = Edition.tryCreate(props({ isbn10: '0306406152' })).instance;
    expect(edition.isbn13).toBe('9780306406157');
    expect(edition.isbn10).toBe('0306406152');
  });

  test('ISBNs are stored normalized', () => {
    const edition = Edition.tryCreate(props({ isbn13: '978-0-306-40615-7' })).instance;
    expect(edition.isbn13).toBe('9780306406157');
  });

  test('two ISBNs that disagree fail with ISBN_MISMATCH', () =>
    expect(Edition.tryCreate(props({ isbn13: '9780306406157', isbn10: '8535902775' })).errors).toEqual([
      'ISBN_MISMATCH',
    ]));

  test('two ISBNs that agree are accepted', () =>
    expect(Edition.tryCreate(props({ isbn13: '9780306406157', isbn10: '0306406152' })).isOk).toBe(true));

  test('a bad ISBN check digit fails with INVALID_ISBN', () =>
    expect(Edition.tryCreate(props({ isbn10: '0306406153' })).errors).toEqual(['INVALID_ISBN']));

  test.each([0, 20001, 1.5])('page count %s fails with EDITION_PAGE_COUNT_INVALID', (pageCount) =>
    expect(Edition.tryCreate(props({ pageCount })).errors).toEqual(['EDITION_PAGE_COUNT_INVALID']),
  );

  test('page count at the limits is accepted', () => {
    expect(Edition.tryCreate(props({ pageCount: 1 })).instance.pageCount).toBe(1);
    expect(Edition.tryCreate(props({ pageCount: 20000 })).instance.pageCount).toBe(20000);
  });

  test('an unknown format fails and a missing one becomes physical', () => {
    expect(Edition.tryCreate(props({ format: 'vinyl' })).errors).toEqual(['EDITION_FORMAT_INVALID']);
    expect(Edition.tryCreate(props()).instance.format).toBe('physical');
    expect(Edition.tryCreate(props({ format: 'ebook' })).instance.format).toBe('ebook');
  });

  test('an invalid publication date fails', () =>
    expect(Edition.tryCreate(props({ publishedOn: '2019-13' })).errors).toEqual(['INVALID_PARTIAL_DATE']));

  test('a partial publication date is kept as given', () =>
    expect(Edition.tryCreate(props({ publishedOn: '2019-03' })).instance.publishedOn).toBe('2019-03'));

  test.each(['ftp://x', 'http://x/y.jpg', 'not a url'])('cover %s fails with EDITION_COVER_URL_INVALID', (coverUrl) =>
    expect(Edition.tryCreate(props({ coverUrl })).errors).toEqual(['EDITION_COVER_URL_INVALID']),
  );

  test('an https cover is accepted', () =>
    expect(Edition.tryCreate(props({ coverUrl: 'https://x/y.jpg' })).instance.coverUrl).toBe('https://x/y.jpg'));

  test('a three-letter language fails with INVALID_LANGUAGE_CODE', () =>
    expect(Edition.tryCreate(props({ language: 'por' })).errors).toEqual(['INVALID_LANGUAGE_CODE']));

  test('title and text limits use their own codes', () => {
    expect(Edition.tryCreate(props({ title: ' ' })).errors).toEqual(['EDITION_TITLE_TOO_SHORT']);
    expect(Edition.tryCreate(props({ title: 'a'.repeat(501) })).errors).toEqual(['EDITION_TITLE_TOO_LONG']);
    expect(Edition.tryCreate(props({ subtitle: 'a'.repeat(501) })).errors).toEqual(['EDITION_SUBTITLE_TOO_LONG']);
    expect(Edition.tryCreate(props({ publisherName: 'a'.repeat(201) })).errors).toEqual(['EDITION_PUBLISHER_TOO_LONG']);
  });

  test('a blank subtitle or publisher is absent', () => {
    const edition = Edition.tryCreate(props({ subtitle: ' ', publisherName: '' })).instance;
    expect(edition.subtitle).toBeUndefined();
    expect(edition.publisherName).toBeUndefined();
  });

  test('a missing work id fails', () =>
    expect(Edition.tryCreate(props({ workId: '' })).errors).toEqual(['INVALID_ID']));
});
