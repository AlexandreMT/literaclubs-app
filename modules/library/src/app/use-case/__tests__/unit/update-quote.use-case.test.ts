import {
  LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
  LibraryErrors,
  LibraryItem,
  Quote,
  UpdateQuote,
  Visibility,
} from '../../../../index';
import { aBook, aReading } from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';
import { InMemoryQuoteRepository } from '../mock/in-memory-quote.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const READING_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const QUOTE_1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const MISSING_QUOTE_ID = '88888888-8888-4888-8888-888888888888';
const CREATED_AT = new Date('2026-11-01T10:00:00.000Z');
const NOW = new Date('2026-12-08T12:00:00.000Z');

describe('UpdateQuote', () => {
  let items: InMemoryLibraryItemRepository;
  let quotes: InMemoryQuoteRepository;
  let events: FakeEventPublisher;
  let useCase: UpdateQuote;

  beforeEach(() => {
    items = new InMemoryLibraryItemRepository();
    quotes = new InMemoryQuoteRepository();
    events = new FakeEventPublisher();
    useCase = new UpdateQuote(quotes, items, events, () => NOW);
  });

  test('publishes when becoming public or staying public with new text, and stays silent otherwise', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [aReading({ id: READING_1, totalPages: 300 })],
      }),
    );
    await items.create(book);

    const quote = Quote.create({
      id: QUOTE_1,
      accountId: OWNER_ID,
      libraryItemId: book.id,
      readingId: READING_1,
      text: 'Original text',
      page: 20,
      visibility: Visibility.PRIVATE,
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
    });
    await quotes.save(quote);

    // 1. private -> private (no publish)
    const stayPrivate = await useCase.execute({
      accountId: OWNER_ID,
      quoteId: QUOTE_1,
      text: 'Still private',
    });
    expect(stayPrivate.isOk).toBe(true);
    expect(events.published).toEqual([]);

    // 2. private -> public (publishes)
    const madePublic = await useCase.execute({
      accountId: OWNER_ID,
      quoteId: QUOTE_1,
      visibility: Visibility.PUBLIC,
    });
    expect(madePublic.isOk).toBe(true);
    expect(events.published).toHaveLength(1);
    expect(events.published[0]).toEqual({
      name: LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
      occurredAt: NOW,
      payload: { accountId: OWNER_ID, workId: book.workId, quoteId: QUOTE_1 },
    });

    // 3. public -> public with only page change or whitespace-equivalent text (no publish)
    await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1, page: 25 });
    await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1, text: '  Still private  ' });
    expect(events.published).toHaveLength(1);

    // 4. public -> public with new text (publishes)
    await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1, text: 'Updated public text' });
    expect(events.published).toHaveLength(2);

    // 5. public -> private with new text (no publish)
    await useCase.execute({
      accountId: OWNER_ID,
      quoteId: QUOTE_1,
      text: 'Hidden again',
      visibility: Visibility.PRIVATE,
    });
    expect(events.published).toHaveLength(2);
    expect(quotes.only().text).toBe('Hidden again');
    expect(quotes.only().page).toBe(25);
    expect(quotes.only().visibility).toBe(Visibility.PRIVATE);
  });

  test('rejects page over linked reading totalPages', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [aReading({ id: READING_1, totalPages: 200 })],
      }),
    );
    await items.create(book);
    await quotes.save(
      Quote.create({
        id: QUOTE_1,
        accountId: OWNER_ID,
        libraryItemId: book.id,
        readingId: READING_1,
        text: 'Original',
        page: 50,
        visibility: Visibility.PRIVATE,
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      }),
    );

    const over = await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1, page: 201 });
    expect(over.errors).toEqual([LibraryErrors.QUOTE_PAGE_OVER_TOTAL]);
    expect(quotes.only().page).toBe(50);
  });

  test('a quote of another account, missing quote, or deleted quote fails QUOTE_NOT_FOUND', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID }));
    await items.create(book);
    const live = Quote.create({
      id: QUOTE_1,
      accountId: OWNER_ID,
      libraryItemId: book.id,
      text: 'Owned',
      page: 10,
      visibility: Visibility.PRIVATE,
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
    });
    await quotes.save(live);

    expect((await useCase.execute({ accountId: OTHER_ACCOUNT_ID, quoteId: QUOTE_1, text: 'Hijack' })).errors).toEqual([
      LibraryErrors.QUOTE_NOT_FOUND,
    ]);
    expect((await useCase.execute({ accountId: OWNER_ID, quoteId: MISSING_QUOTE_ID, text: 'Missing' })).errors).toEqual(
      [LibraryErrors.QUOTE_NOT_FOUND],
    );

    await quotes.save(live.softDelete(CREATED_AT).instance);
    expect((await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1, text: 'Deleted' })).errors).toEqual([
      LibraryErrors.QUOTE_NOT_FOUND,
    ]);
  });

  test('validates ids and patch fields and handles save/event failures', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID }));
    await items.create(book);
    await quotes.save(
      Quote.create({
        id: QUOTE_1,
        accountId: OWNER_ID,
        libraryItemId: book.id,
        text: 'Owned',
        page: 10,
        visibility: Visibility.PRIVATE,
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
      }),
    );

    expect((await useCase.execute({ accountId: 'bad', quoteId: QUOTE_1, text: 'x' })).errors).toEqual(['INVALID_ID']);
    expect((await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1, text: '   ' })).errors).toEqual([
      LibraryErrors.QUOTE_TEXT_REQUIRED,
    ]);
    expect((await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1, page: 0 })).errors).toEqual([
      LibraryErrors.QUOTE_PAGE_INVALID,
    ]);
    expect(
      (await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1, visibility: 'bad' as Visibility })).errors,
    ).toEqual([LibraryErrors.VISIBILITY_INVALID]);

    quotes.failOnSave = 'DB_ERROR';
    expect(
      (await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1, visibility: Visibility.PUBLIC })).errors,
    ).toEqual(['DB_ERROR']);
    expect(events.published).toEqual([]);

    quotes.failOnSave = undefined;
    events.shouldThrow = true;
    const ok = await useCase.execute({ accountId: OWNER_ID, quoteId: QUOTE_1, visibility: Visibility.PUBLIC });
    expect(ok.isOk).toBe(true);
    expect(quotes.only().visibility).toBe(Visibility.PUBLIC);
  });
});
