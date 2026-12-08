import type { WorkSummaryDTO } from '@literaclubs/catalog';
import {
  DisplayedShelf,
  GetBookPage,
  LibraryErrors,
  LibraryItem,
  Reading,
  ReadingStatus,
  Shelf,
  Visibility,
} from '../../../../index';
import { FakeBookPageQuery } from '../mock/fake-book-page.query';
import { FakeWorkSummariesQuery } from '../mock/fake-work-summaries.query';

const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ACCOUNT_ID = '11111111-1111-4111-8111-111111111112';
const WORK_ID = '22222222-2222-4222-8222-222222222221';
const BOOK_ID = '33333333-3333-4333-8333-333333333331';
const EDITION_1 = '55555555-5555-4555-8555-555555555551';
const EDITION_2 = '55555555-5555-4555-8555-555555555552';
const CLUB_ID = '66666666-6666-4666-8666-666666666661';
const CLUB_READING_ID = '77777777-7777-4777-8777-777777777771';
const READING_1 = '44444444-4444-4444-8444-444444444441';
const READING_2 = '44444444-4444-4444-8444-444444444442';
const READING_3 = '44444444-4444-4444-8444-444444444443';
const QUOTE_1 = '88888888-8888-4888-8888-888888888881';
const QUOTE_2 = '88888888-8888-4888-8888-888888888882';
const QUOTE_ORPHAN = '88888888-8888-4888-8888-888888888883';

function makeWork(overrides: Partial<WorkSummaryDTO> = {}): WorkSummaryDTO {
  return {
    workId: WORK_ID,
    title: 'Dom Casmurro',
    authors: ['Machado de Assis'],
    unreviewed: false,
    defaultEdition: {
      editionId: EDITION_1,
      coverUrl: 'https://covers.example/dom-casmurro.jpg',
      pageCount: 256,
      publishedYear: 1899,
    },
    ...overrides,
  };
}

function makeReading(overrides: Partial<Parameters<typeof Reading.create>[0]> = {}): Reading {
  const now = new Date('2026-10-01T12:00:00.000Z');
  return Reading.create({
    id: READING_1,
    status: ReadingStatus.FINISHED,
    ratingVisibility: Visibility.PRIVATE,
    createdAt: now,
    updatedAt: now,
    statusChangedAt: now,
    ...overrides,
  });
}

function makeBook(overrides: Partial<Parameters<typeof LibraryItem.create>[0]> = {}): LibraryItem {
  const now = new Date('2026-10-01T12:00:00.000Z');
  return LibraryItem.create({
    id: BOOK_ID,
    accountId: ACCOUNT_ID,
    workId: WORK_ID,
    preferredEditionId: EDITION_1,
    readings: [makeReading()],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  });
}

describe('GetBookPage', () => {
  let bookPageQuery: FakeBookPageQuery;
  let works: FakeWorkSummariesQuery;
  let useCase: GetBookPage;

  beforeEach(() => {
    bookPageQuery = new FakeBookPageQuery();
    works = new FakeWorkSummariesQuery();
    useCase = new GetBookPage(bookPageQuery, works);
  });

  test('selects the open reading by default, numbers readings by LibraryItem.orderedReadings, and maps quotes and notes', async () => {
    // Deliberately pass readings out of chronological order so numbering comes from LibraryItem.orderedReadings:
    // #1: undated finished, #2: finished 2024-06, #3: open reading 2026-11-01
    const undatedFinished = makeReading({
      id: READING_1,
      status: ReadingStatus.FINISHED,
      rating: 4,
      ratingVisibility: Visibility.PUBLIC,
      notes: 'First reading notes',
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const datedFinished = makeReading({
      id: READING_2,
      status: ReadingStatus.FINISHED,
      editionId: EDITION_1,
      totalPages: 256,
      startedOn: '2024-05-01',
      finishedOn: '2024-06',
      progress: { kind: 'page', value: 256 },
      notes: 'Second reading notes',
      clubId: CLUB_ID,
      clubReadingId: CLUB_READING_ID,
      createdAt: new Date('2024-05-01T00:00:00.000Z'),
    });
    const openReading = makeReading({
      id: READING_3,
      status: ReadingStatus.READING,
      editionId: EDITION_2,
      totalPages: 312,
      startedOn: '2026-11-01',
      progress: { kind: 'page', value: 84 },
      notes: 'Current notes',
      createdAt: new Date('2026-11-01T00:00:00.000Z'),
    });

    const book = makeBook({
      preferredEditionId: EDITION_2,
      readings: [openReading, datedFinished, undatedFinished],
    });
    const work = makeWork();
    works.add(work);
    bookPageQuery.add({
      item: book,
      quotes: [
        {
          quoteId: QUOTE_2,
          readingId: READING_3,
          text: 'A imaginação foi a companheira de toda a minha existência.',
          page: 80,
          visibility: Visibility.PUBLIC,
          createdAt: new Date('2026-11-05T14:00:00.000Z'),
        },
        {
          quoteId: QUOTE_ORPHAN,
          text: 'General quote without reading link.',
          page: 12,
          visibility: Visibility.PRIVATE,
          createdAt: new Date('2026-02-01T10:00:00.000Z'),
        },
        {
          quoteId: QUOTE_1,
          readingId: '44444444-4444-4444-8444-444444444499', // deleted reading no longer on item -> numberOf = 0
          text: 'Quote from removed reading.',
          page: 5,
          visibility: Visibility.PRIVATE,
          createdAt: new Date('2025-01-01T10:00:00.000Z'),
        },
      ],
    });

    const out = await useCase.execute({ accountId: ACCOUNT_ID, bookId: BOOK_ID });

    expect(out.isOk).toBe(true);
    expect(out.instance.bookId).toBe(BOOK_ID);
    expect(out.instance.work).toEqual(work);
    expect(out.instance.displayedShelf).toBe(DisplayedShelf.READING);
    expect(out.instance.preferredEditionId).toBe(EDITION_2);
    expect(out.instance.rereadCount).toBe(1);

    expect(out.instance.readings.map((r) => [r.readingId, r.number])).toEqual([
      [READING_1, book.numberOf(READING_1)],
      [READING_2, book.numberOf(READING_2)],
      [READING_3, book.numberOf(READING_3)],
    ]);
    expect(out.instance.readings[0]).toEqual({
      readingId: READING_1,
      number: 1,
      status: ReadingStatus.FINISHED,
      rating: 4,
      ratingVisibility: Visibility.PUBLIC,
      isUndated: true,
    });
    expect('notes' in out.instance.readings[0]!).toBe(false);
    expect(out.instance.readings[1]).toEqual({
      readingId: READING_2,
      number: 2,
      status: ReadingStatus.FINISHED,
      editionId: EDITION_1,
      totalPages: 256,
      startedOn: '2024-05-01',
      finishedOn: '2024-06',
      progress: { kind: 'page', value: 256 },
      ratingVisibility: Visibility.PRIVATE,
      clubId: CLUB_ID,
      clubReadingId: CLUB_READING_ID,
      isUndated: false,
    });

    expect(out.instance.selected).toEqual({
      readingId: READING_3,
      number: 3,
      status: ReadingStatus.READING,
      editionId: EDITION_2,
      totalPages: 312,
      startedOn: '2026-11-01',
      progress: { kind: 'page', value: 84 },
      ratingVisibility: Visibility.PRIVATE,
      isUndated: false,
      notes: 'Current notes',
    });

    expect(out.instance.quotes).toEqual([
      {
        quoteId: QUOTE_2,
        readingId: READING_3,
        readingNumber: 3,
        text: 'A imaginação foi a companheira de toda a minha existência.',
        page: 80,
        visibility: Visibility.PUBLIC,
        createdAt: '2026-11-05T14:00:00.000Z',
      },
      {
        quoteId: QUOTE_ORPHAN,
        text: 'General quote without reading link.',
        page: 12,
        visibility: Visibility.PRIVATE,
        createdAt: '2026-02-01T10:00:00.000Z',
      },
      {
        quoteId: QUOTE_1,
        readingId: '44444444-4444-4444-8444-444444444499',
        text: 'Quote from removed reading.',
        page: 5,
        visibility: Visibility.PRIVATE,
        createdAt: '2025-01-01T10:00:00.000Z',
      },
    ]);
    expect('readingNumber' in out.instance.quotes[1]!).toBe(false);
    expect('readingNumber' in out.instance.quotes[2]!).toBe(false);
  });

  test('selects latest reading when no open reading exists, or null for shelf-only book, or explicit readingNumber', async () => {
    const first = makeReading({
      id: READING_1,
      status: ReadingStatus.FINISHED,
      startedOn: '2023-01-01',
      finishedOn: '2023-01-20',
      notes: 'Notes for #1',
    });
    const latest = makeReading({
      id: READING_2,
      status: ReadingStatus.PAUSED,
      startedOn: '2026-09-01',
    });
    const closedLatest = makeReading({
      id: READING_3,
      status: ReadingStatus.ABANDONED,
      startedOn: '2025-03-01',
    });

    // Latest closed reading when no open reading exists
    const closedBook = makeBook({ readings: [first, closedLatest] });
    works.add(makeWork());
    bookPageQuery.add({ item: closedBook, quotes: [] });

    const defaultClosed = await useCase.execute({ accountId: ACCOUNT_ID, bookId: BOOK_ID });
    expect(defaultClosed.isOk).toBe(true);
    expect(defaultClosed.instance.selected?.readingId).toBe(READING_3);
    expect(defaultClosed.instance.selected?.number).toBe(2);

    // Explicit ?reading=1 selects #1 and includes its notes
    const explicitFirst = await useCase.execute({
      accountId: ACCOUNT_ID,
      bookId: BOOK_ID,
      readingNumber: 1,
    });
    expect(explicitFirst.isOk).toBe(true);
    expect(explicitFirst.instance.selected).toEqual({
      readingId: READING_1,
      number: 1,
      status: ReadingStatus.FINISHED,
      startedOn: '2023-01-01',
      finishedOn: '2023-01-20',
      ratingVisibility: Visibility.PRIVATE,
      isUndated: false,
      notes: 'Notes for #1',
    });

    // Explicit ?reading=1 overrides open reading (#2)
    const openBook = makeBook({ readings: [first, latest] });
    bookPageQuery.add({ item: openBook, quotes: [] });
    const overrideOpen = await useCase.execute({
      accountId: ACCOUNT_ID,
      bookId: BOOK_ID,
      readingNumber: 1,
    });
    expect(overrideOpen.isOk).toBe(true);
    expect(overrideOpen.instance.selected?.readingId).toBe(READING_1);

    // Shelf-only book has readings: [] and selected: null
    const shelfBook = makeBook({
      shelf: Shelf.TO_READ,
      preferredEditionId: undefined,
      readings: [],
    });
    bookPageQuery.add({ item: shelfBook, quotes: [] });
    const shelfOut = await useCase.execute({ accountId: ACCOUNT_ID, bookId: BOOK_ID });
    expect(shelfOut.isOk).toBe(true);
    expect(shelfOut.instance.displayedShelf).toBe(DisplayedShelf.TO_READ);
    expect(shelfOut.instance.readings).toEqual([]);
    expect(shelfOut.instance.selected).toBeNull();
    expect(shelfOut.instance.rereadCount).toBe(0);
  });

  test('fails READING_NUMBER_INVALID when readingNumber is non-positive, non-integer, or out of range', async () => {
    const book = makeBook({ readings: [makeReading()] });
    works.add(makeWork());
    bookPageQuery.add({ item: book, quotes: [] });

    for (const bad of [0, -1, 1.5, Number.NaN]) {
      const res = await useCase.execute({
        accountId: ACCOUNT_ID,
        bookId: BOOK_ID,
        readingNumber: bad,
      });
      expect(res.isFailure).toBe(true);
      expect(res.errors).toEqual([LibraryErrors.READING_NUMBER_INVALID]);
    }
    expect(bookPageQuery.calls).toEqual([]);

    const outOfRange = await useCase.execute({
      accountId: ACCOUNT_ID,
      bookId: BOOK_ID,
      readingNumber: 9,
    });
    expect(outOfRange.isFailure).toBe(true);
    expect(outOfRange.errors).toEqual([LibraryErrors.READING_NUMBER_INVALID]);

    // Shelf-only book with readingNumber=1 is also out of range
    bookPageQuery.add({
      item: makeBook({ shelf: Shelf.WISHLIST, readings: [] }),
      quotes: [],
    });
    const shelfWithNumber = await useCase.execute({
      accountId: ACCOUNT_ID,
      bookId: BOOK_ID,
      readingNumber: 1,
    });
    expect(shelfWithNumber.isFailure).toBe(true);
    expect(shelfWithNumber.errors).toEqual([LibraryErrors.READING_NUMBER_INVALID]);
  });

  test('fails BOOK_NOT_FOUND for missing book or another account book, and WORK_NOT_FOUND when work is absent', async () => {
    works.add(makeWork());

    const missing = await useCase.execute({ accountId: ACCOUNT_ID, bookId: BOOK_ID });
    expect(missing.isFailure).toBe(true);
    expect(missing.errors).toEqual([LibraryErrors.BOOK_NOT_FOUND]);
    expect(works.calls).toEqual([]);

    // Defense-in-depth if query ignores accountId and returns another account's item
    const otherBook = makeBook({ accountId: OTHER_ACCOUNT_ID });
    bookPageQuery.add({ item: otherBook, quotes: [] });
    const otherOwner = await useCase.execute({
      accountId: ACCOUNT_ID,
      bookId: BOOK_ID,
      readingNumber: 9,
    });
    expect(otherOwner.isFailure).toBe(true);
    expect(otherOwner.errors).toEqual([LibraryErrors.BOOK_NOT_FOUND]);

    // Missing work summary
    const ownedBook = makeBook({ accountId: ACCOUNT_ID });
    bookPageQuery.add({ item: ownedBook, quotes: [] });
    works.works.clear();
    const missingWork = await useCase.execute({ accountId: ACCOUNT_ID, bookId: BOOK_ID });
    expect(missingWork.isFailure).toBe(true);
    expect(missingWork.errors).toEqual([LibraryErrors.WORK_NOT_FOUND]);
  });

  test('validates accountId and bookId and propagates query failures', async () => {
    const invalidIds = await useCase.execute({ accountId: 'bad', bookId: 'also-bad' });
    expect(invalidIds.isFailure).toBe(true);
    expect(invalidIds.errors).toEqual(['INVALID_ID', 'INVALID_ID']);
    expect(bookPageQuery.calls).toEqual([]);

    bookPageQuery.failWith = 'DB_FAILED';
    const queryFail = await useCase.execute({ accountId: ACCOUNT_ID, bookId: BOOK_ID });
    expect(queryFail.isFailure).toBe(true);
    expect(queryFail.errors).toEqual(['DB_FAILED']);

    bookPageQuery.failWith = undefined;
    bookPageQuery.add({ item: makeBook(), quotes: [] });
    works.failWith = 'CATALOG_FAILED';
    const workFail = await useCase.execute({ accountId: ACCOUNT_ID, bookId: BOOK_ID });
    expect(workFail.isFailure).toBe(true);
    expect(workFail.errors).toEqual(['CATALOG_FAILED']);
  });
});
