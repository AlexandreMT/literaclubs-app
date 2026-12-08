import {
  LibraryErrors,
  QUOTE_TEXT_MAX_LENGTH,
  Quote,
  QuoteText,
  type QuoteProps,
  TOTAL_PAGES_MAX,
  Visibility,
} from '../../../../index';

const ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
const BOOK_ID = '22222222-2222-4222-8222-222222222222';
const READING_ID = '33333333-3333-4333-8333-333333333333';
const CREATED_AT = new Date('2026-11-01T10:00:00.000Z');
const UPDATED_AT = new Date('2026-11-02T10:00:00.000Z');
const LATER = new Date('2026-12-08T12:00:00.000Z');
const EVEN_LATER = new Date('2026-12-09T12:00:00.000Z');

function aQuoteProps(overrides: Partial<QuoteProps> = {}): QuoteProps {
  return {
    id: ID,
    accountId: ACCOUNT_ID,
    libraryItemId: BOOK_ID,
    readingId: READING_ID,
    text: 'Capitu tinha olhos de ressaca.',
    page: 64,
    visibility: Visibility.PRIVATE,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

describe('QuoteText', () => {
  test('trims whitespace and allows up to QUOTE_TEXT_MAX_LENGTH', () => {
    expect(QuoteText.create('  Capitu tinha olhos de ressaca.  ').value).toBe('Capitu tinha olhos de ressaca.');
    expect(QuoteText.tryCreate('a'.repeat(QUOTE_TEXT_MAX_LENGTH)).isOk).toBe(true);
  });

  test('rejects empty, whitespace-only, non-string, and over-limit text', () => {
    for (const empty of ['', '   \n\t  ', null as unknown as string, 123 as unknown as string]) {
      expect(QuoteText.tryCreate(empty).errors).toEqual([LibraryErrors.QUOTE_TEXT_REQUIRED]);
    }
    expect(QuoteText.tryCreate('a'.repeat(QUOTE_TEXT_MAX_LENGTH + 1)).errors).toEqual([
      LibraryErrors.QUOTE_TEXT_TOO_LONG,
    ]);
  });
});

describe('Quote', () => {
  test('creates a valid quote, normalizes text and ids, and exposes getters', () => {
    const result = Quote.tryCreate(
      aQuoteProps({
        id: ID.toUpperCase(),
        accountId: ACCOUNT_ID.toUpperCase(),
        libraryItemId: BOOK_ID.toUpperCase(),
        readingId: READING_ID.toUpperCase(),
        text: '  Olhos de cigana oblíqua e dissimulada.  ',
        page: 65,
        visibility: Visibility.PUBLIC,
      }),
    );

    expect(result.isOk).toBe(true);
    const quote = result.instance;
    expect(quote.id).toBe(ID);
    expect(quote.accountId).toBe(ACCOUNT_ID);
    expect(quote.libraryItemId).toBe(BOOK_ID);
    expect(quote.readingId).toBe(READING_ID);
    expect(quote.text).toBe('Olhos de cigana oblíqua e dissimulada.');
    expect(quote.page).toBe(65);
    expect(quote.visibility).toBe(Visibility.PUBLIC);
    expect(quote.deletedAt).toBeNull();
    expect(quote.isDeleted).toBe(false);
    expect(quote.createdAt).toEqual(CREATED_AT);
    expect(quote.updatedAt).toEqual(UPDATED_AT);
  });

  test('allows optional readingId and normalizes blank readingId to undefined', () => {
    expect(Quote.create(aQuoteProps({ readingId: undefined })).readingId).toBeUndefined();
    expect(Quote.create(aQuoteProps({ readingId: '   ' })).readingId).toBeUndefined();
  });

  test('validates ids, text, page, and visibility', () => {
    expect(Quote.tryCreate(aQuoteProps({ id: 'bad' })).errors).toEqual(['INVALID_ID']);
    expect(Quote.tryCreate(aQuoteProps({ accountId: '' })).errors).toEqual(['INVALID_ID']);
    expect(Quote.tryCreate(aQuoteProps({ libraryItemId: 'bad' })).errors).toEqual(['INVALID_ID']);
    expect(Quote.tryCreate(aQuoteProps({ readingId: 'bad' })).errors).toEqual(['INVALID_ID']);
    expect(Quote.tryCreate(aQuoteProps({ readingId: 42 as unknown as string })).errors).toEqual(['INVALID_ID']);
    expect(Quote.tryCreate(aQuoteProps({ text: '   ' })).errors).toEqual([LibraryErrors.QUOTE_TEXT_REQUIRED]);
    expect(Quote.tryCreate(aQuoteProps({ text: 'x'.repeat(QUOTE_TEXT_MAX_LENGTH + 1) })).errors).toEqual([
      LibraryErrors.QUOTE_TEXT_TOO_LONG,
    ]);

    expect(Quote.tryCreate(aQuoteProps({ page: TOTAL_PAGES_MAX })).isOk).toBe(true);

    for (const badPage of [
      0,
      -5,
      1.5,
      TOTAL_PAGES_MAX + 1,
      2_147_483_648,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      '12' as unknown as number,
    ]) {
      expect(Quote.tryCreate(aQuoteProps({ page: badPage })).errors).toEqual([LibraryErrors.QUOTE_PAGE_INVALID]);
    }

    expect(Quote.tryCreate(aQuoteProps({ visibility: 'friends' as Visibility })).errors).toEqual([
      LibraryErrors.VISIBILITY_INVALID,
    ]);
    expect(() => Quote.create(aQuoteProps({ page: 0 }))).toThrow();
  });

  test('edit updates text, page, and visibility via cloneWith and revalidates invariants', () => {
    const quote = Quote.create(aQuoteProps());

    const edited = quote.edit({ text: '  Nova citação  ', page: 99, visibility: Visibility.PUBLIC }, LATER);
    expect(edited.isOk).toBe(true);
    expect(edited.instance.text).toBe('Nova citação');
    expect(edited.instance.page).toBe(99);
    expect(edited.instance.visibility).toBe(Visibility.PUBLIC);
    expect(edited.instance.updatedAt).toEqual(LATER);
    expect(edited.instance.createdAt).toEqual(CREATED_AT);
    expect(quote.text).toBe('Capitu tinha olhos de ressaca.');
    expect(quote.page).toBe(64);
    expect(quote.visibility).toBe(Visibility.PRIVATE);

    const partial = edited.instance.edit({ page: 100 }, EVEN_LATER);
    expect(partial.isOk).toBe(true);
    expect(partial.instance.text).toBe('Nova citação');
    expect(partial.instance.page).toBe(100);
    expect(partial.instance.visibility).toBe(Visibility.PUBLIC);

    expect(quote.edit({ text: '   ' }, LATER).errors).toEqual([LibraryErrors.QUOTE_TEXT_REQUIRED]);
    expect(quote.edit({ page: 0 }, LATER).errors).toEqual([LibraryErrors.QUOTE_PAGE_INVALID]);
    expect(quote.edit({ page: TOTAL_PAGES_MAX + 1 }, LATER).errors).toEqual([LibraryErrors.QUOTE_PAGE_INVALID]);
    expect(quote.edit({ page: 2_147_483_648 }, LATER).errors).toEqual([LibraryErrors.QUOTE_PAGE_INVALID]);
    expect(quote.edit({ page: TOTAL_PAGES_MAX }, LATER).isOk).toBe(true);
    expect(quote.edit({ visibility: 'invalid' as Visibility }, LATER).errors).toEqual([
      LibraryErrors.VISIBILITY_INVALID,
    ]);
  });

  test('softDelete sets deletedAt and is idempotent when already deleted', () => {
    const live = Quote.create(aQuoteProps());

    const deleted = live.softDelete(LATER);
    expect(deleted.isOk).toBe(true);
    expect(deleted.instance.deletedAt).toEqual(LATER);
    expect(deleted.instance.updatedAt).toEqual(LATER);
    expect(deleted.instance.isDeleted).toBe(true);

    const deletedAgain = deleted.instance.softDelete(EVEN_LATER);
    expect(deletedAgain.isOk).toBe(true);
    expect(deletedAgain.instance).toBe(deleted.instance);
    expect(deletedAgain.instance.deletedAt).toEqual(LATER);
    expect(deletedAgain.instance.updatedAt).toEqual(LATER);
  });

  test('restore clears deletedAt and is idempotent when already live', () => {
    const live = Quote.create(aQuoteProps());
    const liveRestore = live.restore(LATER);
    expect(liveRestore.isOk).toBe(true);
    expect(liveRestore.instance).toBe(live);
    expect(liveRestore.instance.updatedAt).toEqual(UPDATED_AT);

    const deleted = live.softDelete(LATER).instance;
    const restored = deleted.restore(EVEN_LATER);
    expect(restored.isOk).toBe(true);
    expect(restored.instance.deletedAt).toBeNull();
    expect(restored.instance.isDeleted).toBe(false);
    expect(restored.instance.updatedAt).toEqual(EVEN_LATER);
  });
});
