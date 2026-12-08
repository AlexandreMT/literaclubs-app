import { LibraryErrors, Quote, RestoreQuote, Visibility } from '../../../../index';
import { InMemoryQuoteRepository } from '../mock/in-memory-quote.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const BOOK_ID = '22222222-2222-4222-8222-222222222222';
const QUOTE_1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const MISSING_QUOTE_ID = '88888888-8888-4888-8888-888888888888';
const CREATED_AT = new Date('2026-11-01T10:00:00.000Z');
const DELETED_AT = new Date('2026-12-01T10:00:00.000Z');
const NOW = new Date('2026-12-08T12:00:00.000Z');

describe('RestoreQuote', () => {
  let quotes: InMemoryQuoteRepository;
  let useCase: RestoreQuote;

  beforeEach(() => {
    quotes = new InMemoryQuoteRepository();
    useCase = new RestoreQuote(quotes, () => NOW);
  });

  test('restores a deleted quote and succeeds without writing when already live', async () => {
    const deleted = Quote.create({
      id: QUOTE_1,
      accountId: OWNER_ID,
      libraryItemId: BOOK_ID,
      text: 'Quote to restore',
      page: 12,
      visibility: Visibility.PUBLIC,
      deletedAt: DELETED_AT,
      createdAt: CREATED_AT,
      updatedAt: DELETED_AT,
    });
    await quotes.save(deleted);
    quotes.saveCalls = 0;

    const first = await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1 });
    expect(first.isOk).toBe(true);
    expect(quotes.only().deletedAt).toBeNull();
    expect(quotes.only().updatedAt).toEqual(NOW);
    expect(quotes.saveCalls).toBe(1);

    const second = await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1 });
    expect(second.isOk).toBe(true);
    expect(quotes.saveCalls).toBe(1);
  });

  test('a quote of another account or missing quote fails QUOTE_NOT_FOUND; invalid ids fail INVALID_ID', async () => {
    await quotes.save(
      Quote.create({
        id: QUOTE_1,
        accountId: OWNER_ID,
        libraryItemId: BOOK_ID,
        text: 'Owned',
        page: 12,
        visibility: Visibility.PRIVATE,
        deletedAt: DELETED_AT,
        createdAt: CREATED_AT,
        updatedAt: DELETED_AT,
      }),
    );

    expect((await useCase.execute({ accountId: OTHER_ACCOUNT_ID, quoteId: QUOTE_1 })).errors).toEqual([
      LibraryErrors.QUOTE_NOT_FOUND,
    ]);
    expect((await useCase.execute({ accountId: OWNER_ID, quoteId: MISSING_QUOTE_ID })).errors).toEqual([
      LibraryErrors.QUOTE_NOT_FOUND,
    ]);
    expect((await useCase.execute({ accountId: 'bad', quoteId: QUOTE_1 })).errors).toEqual(['INVALID_ID']);
    expect((await useCase.execute({ accountId: OWNER_ID, quoteId: '' })).errors).toEqual(['INVALID_ID']);
  });

  test('propagates repository failures', async () => {
    await quotes.save(
      Quote.create({
        id: QUOTE_1,
        accountId: OWNER_ID,
        libraryItemId: BOOK_ID,
        text: 'Owned',
        page: 12,
        visibility: Visibility.PRIVATE,
        deletedAt: DELETED_AT,
        createdAt: CREATED_AT,
        updatedAt: DELETED_AT,
      }),
    );

    quotes.failOnSave = 'DB_ERROR';
    expect((await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1 })).errors).toEqual(['DB_ERROR']);
  });
});
