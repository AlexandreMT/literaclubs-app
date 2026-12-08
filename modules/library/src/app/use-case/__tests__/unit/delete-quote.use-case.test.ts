import { DeleteQuote, LibraryErrors, Quote, Visibility } from '../../../../index';
import { InMemoryQuoteRepository } from '../mock/in-memory-quote.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const BOOK_ID = '22222222-2222-4222-8222-222222222222';
const QUOTE_1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const MISSING_QUOTE_ID = '88888888-8888-4888-8888-888888888888';
const CREATED_AT = new Date('2026-11-01T10:00:00.000Z');
const NOW = new Date('2026-12-08T12:00:00.000Z');

describe('DeleteQuote', () => {
  let quotes: InMemoryQuoteRepository;
  let useCase: DeleteQuote;

  beforeEach(() => {
    quotes = new InMemoryQuoteRepository();
    useCase = new DeleteQuote(quotes, () => NOW);
  });

  test('soft-deletes a live quote and succeeds without writing when already deleted', async () => {
    const live = Quote.create({
      id: QUOTE_1,
      accountId: OWNER_ID,
      libraryItemId: BOOK_ID,
      text: 'Quote to delete',
      page: 12,
      visibility: Visibility.PRIVATE,
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
    });
    await quotes.save(live);
    quotes.saveCalls = 0;

    const first = await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1 });
    expect(first.isOk).toBe(true);
    expect(quotes.only().deletedAt).toEqual(NOW);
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
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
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
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      }),
    );

    quotes.failOnSave = 'DB_ERROR';
    expect((await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1 })).errors).toEqual(['DB_ERROR']);
  });
});
