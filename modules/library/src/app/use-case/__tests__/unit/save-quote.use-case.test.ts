import {
  LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
  LibraryErrors,
  LibraryItem,
  QUOTE_TEXT_MAX_LENGTH,
  ReadingStatus,
  SaveQuote,
  Shelf,
  Visibility,
} from '../../../../index';
import { aBook, aReading } from '../../../../library-item/model/__tests__/mock/library-item.mock';
import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import { InMemoryLibraryItemRepository } from '../mock/in-memory-library-item.repository';
import { InMemoryQuoteRepository } from '../mock/in-memory-quote.repository';

const OWNER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '99999999-9999-4999-8999-999999999999';
const READING_WITH_PAGES = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const READING_NO_PAGES = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const OTHER_BOOK_READING = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const MISSING_BOOK_ID = '88888888-8888-4888-8888-888888888888';
const NOW = new Date('2026-12-08T12:00:00.000Z');

describe('SaveQuote', () => {
  let items: InMemoryLibraryItemRepository;
  let quotes: InMemoryQuoteRepository;
  let events: FakeEventPublisher;
  let useCase: SaveQuote;

  beforeEach(() => {
    items = new InMemoryLibraryItemRepository();
    quotes = new InMemoryQuoteRepository();
    events = new FakeEventPublisher();
    useCase = new SaveQuote(items, quotes, events, () => NOW);
  });

  test('saves a private quote linked to a reading without publishing and trims text', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [aReading({ id: READING_WITH_PAGES, totalPages: 250 })],
      }),
    );
    await items.create(book);

    const out = await useCase.execute({
      accountId: OWNER_ID,
      bookId: book.id,
      readingId: READING_WITH_PAGES,
      text: '  Capitu tinha olhos de ressaca.  ',
      page: 250,
      visibility: Visibility.PRIVATE,
    });

    expect(out.isOk).toBe(true);
    const saved = quotes.only();
    expect(out.instance).toEqual({ quoteId: saved.id });
    expect(saved.accountId).toBe(OWNER_ID);
    expect(saved.libraryItemId).toBe(book.id);
    expect(saved.readingId).toBe(READING_WITH_PAGES);
    expect(saved.text).toBe('Capitu tinha olhos de ressaca.');
    expect(saved.page).toBe(250);
    expect(saved.visibility).toBe(Visibility.PRIVATE);
    expect(saved.createdAt).toEqual(NOW);
    expect(saved.updatedAt).toEqual(NOW);
    expect(events.published).toEqual([]);
  });

  test('saves a public quote without readingId and publishes library.public_quote_saved', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        shelf: Shelf.TO_READ,
        readings: [],
      }),
    );
    await items.create(book);

    const out = await useCase.execute({
      accountId: OWNER_ID,
      bookId: book.id,
      text: 'A imaginação foi a companheira de toda a minha existência.',
      page: 400,
      visibility: Visibility.PUBLIC,
    });

    expect(out.isOk).toBe(true);
    expect(quotes.only().readingId).toBeUndefined();
    expect(events.published).toEqual([
      {
        name: LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
        occurredAt: NOW,
        payload: {
          accountId: OWNER_ID,
          workId: book.workId,
          quoteId: out.instance.quoteId,
        },
      },
    ]);
  });

  test('page over the reading total fails QUOTE_PAGE_OVER_TOTAL; reading without totalPages allows any positive page', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [
          aReading({
            id: READING_WITH_PAGES,
            status: ReadingStatus.FINISHED,
            startedOn: '2026-01-01',
            finishedOn: '2026-01-10',
            totalPages: 200,
          }),
          aReading({
            id: READING_NO_PAGES,
            status: ReadingStatus.READING,
            startedOn: '2026-11-01',
            totalPages: undefined,
          }),
        ],
      }),
    );
    await items.create(book);

    const over = await useCase.execute({
      accountId: OWNER_ID,
      bookId: book.id,
      readingId: READING_WITH_PAGES,
      text: 'Over total',
      page: 201,
      visibility: Visibility.PRIVATE,
    });
    expect(over.errors).toEqual([LibraryErrors.QUOTE_PAGE_OVER_TOTAL]);
    expect(quotes.saveCalls).toBe(0);

    const unlinkedTotal = await useCase.execute({
      accountId: OWNER_ID,
      bookId: book.id,
      readingId: READING_NO_PAGES,
      text: 'No total known',
      page: 999,
      visibility: Visibility.PRIVATE,
    });
    expect(unlinkedTotal.isOk).toBe(true);
  });

  test('rejects unowned/missing book, reading from another book, and invalid input', async () => {
    const book = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        readings: [aReading({ id: READING_WITH_PAGES, totalPages: 200 })],
      }),
    );
    const otherBook = LibraryItem.create(
      aBook({
        accountId: OWNER_ID,
        workId: '22222222-2222-4222-8222-222222222299',
        readings: [aReading({ id: OTHER_BOOK_READING, totalPages: 300 })],
      }),
    );
    await items.create(book);
    await items.create(otherBook);

    expect(
      (
        await useCase.execute({
          accountId: OTHER_ACCOUNT_ID,
          bookId: book.id,
          text: 'Hijack',
          page: 10,
          visibility: Visibility.PRIVATE,
        })
      ).errors,
    ).toEqual([LibraryErrors.BOOK_NOT_FOUND]);

    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          bookId: MISSING_BOOK_ID,
          text: 'Missing',
          page: 10,
          visibility: Visibility.PRIVATE,
        })
      ).errors,
    ).toEqual([LibraryErrors.BOOK_NOT_FOUND]);

    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          bookId: book.id,
          readingId: OTHER_BOOK_READING,
          text: 'Wrong reading',
          page: 10,
          visibility: Visibility.PRIVATE,
        })
      ).errors,
    ).toEqual([LibraryErrors.READING_NOT_FOUND]);

    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          bookId: book.id,
          text: '   ',
          page: 10,
          visibility: Visibility.PRIVATE,
        })
      ).errors,
    ).toEqual([LibraryErrors.QUOTE_TEXT_REQUIRED]);

    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          bookId: book.id,
          text: 'a'.repeat(QUOTE_TEXT_MAX_LENGTH + 1),
          page: 10,
          visibility: Visibility.PRIVATE,
        })
      ).errors,
    ).toEqual([LibraryErrors.QUOTE_TEXT_TOO_LONG]);

    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          bookId: book.id,
          text: 'Valid',
          page: 0,
          visibility: Visibility.PRIVATE,
        })
      ).errors,
    ).toEqual([LibraryErrors.QUOTE_PAGE_INVALID]);

    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          bookId: book.id,
          text: 'Valid',
          page: 10,
          visibility: 'friends' as Visibility,
        })
      ).errors,
    ).toEqual([LibraryErrors.VISIBILITY_INVALID]);

    expect(
      (
        await useCase.execute({
          accountId: 'bad',
          bookId: book.id,
          text: 'Valid',
          page: 10,
          visibility: Visibility.PRIVATE,
        })
      ).errors,
    ).toEqual(['INVALID_ID']);

    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          bookId: book.id,
          readingId: 'bad',
          text: 'Valid',
          page: 10,
          visibility: Visibility.PRIVATE,
        })
      ).errors,
    ).toEqual(['INVALID_ID']);
  });

  test('save failure stops before publishing; event publisher failure does not fail command', async () => {
    const book = LibraryItem.create(aBook({ accountId: OWNER_ID, readings: [aReading({ id: READING_WITH_PAGES })] }));
    await items.create(book);

    quotes.failOnSave = 'DB_ERROR';
    expect(
      (
        await useCase.execute({
          accountId: OWNER_ID,
          bookId: book.id,
          text: 'Public quote',
          page: 10,
          visibility: Visibility.PUBLIC,
        })
      ).errors,
    ).toEqual(['DB_ERROR']);
    expect(events.published).toEqual([]);

    quotes.failOnSave = undefined;
    events.shouldThrow = true;
    const ok = await useCase.execute({
      accountId: OWNER_ID,
      bookId: book.id,
      text: 'Public quote',
      page: 10,
      visibility: Visibility.PUBLIC,
    });
    expect(ok.isOk).toBe(true);
    expect(quotes.only().text).toBe('Public quote');
  });
});
