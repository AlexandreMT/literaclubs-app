import type { WorkSummaryDTO } from '@literaclubs/catalog';
import {
  DisplayedShelf,
  LIBRARY_BOOKS_PAGE_SIZE,
  LibraryErrors,
  type LibraryBookCardRowDTO,
  type LibraryBooksRowsDTO,
  ListLibraryBooks,
} from '../../../../index';
import { FakeLibraryBooksQuery } from '../mock/fake-library-books.query';
import { FakeWorkSummariesQuery } from '../mock/fake-work-summaries.query';

const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
const WORK_A = '22222222-2222-4222-8222-222222222221';
const WORK_B = '22222222-2222-4222-8222-222222222222';
const WORK_C = '22222222-2222-4222-8222-222222222223';
const WORK_MISSING = '22222222-2222-4222-8222-222222222299';

const BOOK_1 = '33333333-3333-4333-8333-333333333331';
const BOOK_2 = '33333333-3333-4333-8333-333333333332';
const BOOK_3 = '33333333-3333-4333-8333-333333333333';
const READING_1 = '44444444-4444-4444-8444-444444444441';
const READING_2 = '44444444-4444-4444-8444-444444444442';

const EMPTY_COUNTS: Record<DisplayedShelf, number> = {
  [DisplayedShelf.READING]: 0,
  [DisplayedShelf.PAUSED]: 0,
  [DisplayedShelf.TO_READ]: 0,
  [DisplayedShelf.WISHLIST]: 0,
  [DisplayedShelf.FINISHED]: 0,
  [DisplayedShelf.ABANDONED]: 0,
};

function makeWork(workId: string, overrides: Partial<WorkSummaryDTO> = {}): WorkSummaryDTO {
  return {
    workId,
    title: `Title ${workId.slice(-1)}`,
    authors: ['Autora Teste'],
    unreviewed: false,
    defaultEdition: {
      editionId: '55555555-5555-4555-8555-555555555551',
      coverUrl: `https://covers.example/${workId.slice(-1)}.jpg`,
      pageCount: 250,
      publishedYear: 2020,
    },
    ...overrides,
  };
}

function makeRows(overrides: Partial<LibraryBooksRowsDTO> = {}): LibraryBooksRowsDTO {
  return {
    items: [],
    page: 1,
    pageSize: LIBRARY_BOOKS_PAGE_SIZE,
    total: 0,
    counts: { ...EMPTY_COUNTS },
    years: [],
    ...overrides,
  };
}

describe('ListLibraryBooks', () => {
  let rows: FakeLibraryBooksQuery;
  let works: FakeWorkSummariesQuery;
  let useCase: ListLibraryBooks;

  beforeEach(() => {
    rows = new FakeLibraryBooksQuery();
    works = new FakeWorkSummariesQuery();
    useCase = new ListLibraryBooks(rows, works);
  });

  test('joins catalog title, authors, and default edition cover onto book cards without year', async () => {
    const pausedCard: LibraryBookCardRowDTO = {
      bookId: BOOK_1,
      workId: WORK_A,
      displayedShelf: DisplayedShelf.PAUSED,
      reading: {
        readingId: READING_1,
        number: 1,
        progress: { kind: 'page', value: 112 },
        totalPages: 448,
        startedOn: '2026-10-01',
        statusChangedAt: '2026-11-12T10:00:00.000Z',
      },
    };
    const finishedCard: LibraryBookCardRowDTO = {
      bookId: BOOK_2,
      workId: WORK_B,
      displayedShelf: DisplayedShelf.FINISHED,
      finishedOn: '2026-09-12',
    };
    const wishlistCard: LibraryBookCardRowDTO = {
      bookId: BOOK_3,
      workId: WORK_C,
      displayedShelf: DisplayedShelf.WISHLIST,
    };

    const counts = {
      ...EMPTY_COUNTS,
      [DisplayedShelf.PAUSED]: 1,
      [DisplayedShelf.FINISHED]: 1,
      [DisplayedShelf.WISHLIST]: 1,
    };

    rows.rows = makeRows({
      items: [pausedCard, finishedCard, wishlistCard],
      page: 2,
      pageSize: LIBRARY_BOOKS_PAGE_SIZE,
      total: 27,
      counts,
      years: [2026, 2024],
    });

    works.add(makeWork(WORK_A, { title: 'Cem Anos de Solidão', authors: ['Gabriel García Márquez'] }));
    works.add(
      makeWork(WORK_B, {
        title: 'Ponciá Vicêncio',
        authors: ['Conceição Evaristo'],
        defaultEdition: null,
      }),
    );
    works.add(
      makeWork(WORK_C, {
        title: 'Quarto de Despejo',
        authors: ['Carolina Maria de Jesus'],
        defaultEdition: { editionId: '55555555-5555-4555-8555-555555555552' },
      }),
    );

    const out = await useCase.execute({
      accountId: ACCOUNT_ID,
      shelf: DisplayedShelf.PAUSED,
      page: 2,
    });

    expect(out.isOk).toBe(true);
    expect(rows.calls).toEqual([
      {
        accountId: ACCOUNT_ID,
        shelf: DisplayedShelf.PAUSED,
        year: undefined,
        page: 2,
        pageSize: LIBRARY_BOOKS_PAGE_SIZE,
      },
    ]);
    expect(works.calls).toEqual([[WORK_A, WORK_B, WORK_C]]);
    expect(out.instance).toEqual({
      items: [
        {
          ...pausedCard,
          title: 'Cem Anos de Solidão',
          authors: ['Gabriel García Márquez'],
          coverUrl: 'https://covers.example/1.jpg',
        },
        {
          ...finishedCard,
          title: 'Ponciá Vicêncio',
          authors: ['Conceição Evaristo'],
          coverUrl: undefined,
        },
        {
          ...wishlistCard,
          title: 'Quarto de Despejo',
          authors: ['Carolina Maria de Jesus'],
          coverUrl: undefined,
        },
      ],
      page: 2,
      pageSize: LIBRARY_BOOKS_PAGE_SIZE,
      total: 27,
      counts,
      years: [2026, 2024],
    });
    expect('finishedInYear' in out.instance).toBe(false);
  });

  test('preserves finishedInYear and deduplicates repeated workIds when filtering by year', async () => {
    const firstRead: LibraryBookCardRowDTO = {
      bookId: BOOK_1,
      workId: WORK_A,
      displayedShelf: DisplayedShelf.READING,
      openReadingId: '44444444-4444-4444-8444-444444444443',
      finishedOn: '2026-10-15',
      reading: {
        readingId: READING_2,
        number: 2,
        progress: { kind: 'page', value: 256 },
        totalPages: 256,
        startedOn: '2026-10-01',
        statusChangedAt: '2026-10-15T12:00:00.000Z',
      },
    };
    const secondRead: LibraryBookCardRowDTO = {
      bookId: BOOK_1,
      workId: WORK_A,
      displayedShelf: DisplayedShelf.FINISHED,
      finishedOn: '2026-02-01',
      reading: {
        readingId: READING_1,
        number: 1,
        progress: { kind: 'percent', value: 100 },
        startedOn: '2026-01-10',
        statusChangedAt: '2026-02-01T12:00:00.000Z',
      },
    };
    const missingWorkCard: LibraryBookCardRowDTO = {
      bookId: BOOK_2,
      workId: WORK_MISSING,
      displayedShelf: DisplayedShelf.FINISHED,
      finishedOn: '2026-01-05',
      reading: {
        readingId: '44444444-4444-4444-8444-444444444449',
        number: 1,
        statusChangedAt: '2026-01-05T12:00:00.000Z',
      },
    };

    rows.rows = makeRows({
      items: [firstRead, secondRead, missingWorkCard],
      page: 1,
      total: 3,
      counts: { ...EMPTY_COUNTS, [DisplayedShelf.FINISHED]: 2 },
      years: [2026],
      finishedInYear: 3,
    });
    works.add(makeWork(WORK_A, { title: 'Dom Casmurro', authors: ['Machado de Assis'] }));

    const out = await useCase.execute({
      accountId: ACCOUNT_ID,
      year: 2026,
      page: 1,
    });

    expect(out.isOk).toBe(true);
    expect(rows.calls).toEqual([
      {
        accountId: ACCOUNT_ID,
        shelf: undefined,
        year: 2026,
        page: 1,
        pageSize: LIBRARY_BOOKS_PAGE_SIZE,
      },
    ]);
    expect(works.calls).toEqual([[WORK_A, WORK_MISSING]]);
    expect(out.instance.items).toHaveLength(2);
    expect(out.instance.items.map((item) => item.reading?.readingId)).toEqual([READING_2, READING_1]);
    expect(out.instance.items[0]?.openReadingId).toBe('44444444-4444-4444-8444-444444444443');
    expect(out.instance.items[1]?.openReadingId).toBeUndefined();
    expect(out.instance.finishedInYear).toBe(3);
  });

  test('defaults omitted page to 1 and skips querying catalog when items list is empty', async () => {
    const counts = { ...EMPTY_COUNTS, [DisplayedShelf.TO_READ]: 2 };
    rows.rows = makeRows({ items: [], page: 1, total: 0, counts, years: [2025] });

    const out = await useCase.execute({ accountId: ACCOUNT_ID });

    expect(out.isOk).toBe(true);
    expect(rows.calls).toEqual([
      {
        accountId: ACCOUNT_ID,
        shelf: undefined,
        year: undefined,
        page: 1,
        pageSize: LIBRARY_BOOKS_PAGE_SIZE,
      },
    ]);
    expect(works.calls).toEqual([]);
    expect(out.instance).toEqual({
      items: [],
      page: 1,
      pageSize: LIBRARY_BOOKS_PAGE_SIZE,
      total: 0,
      counts,
      years: [2025],
    });
  });

  test('rejects invalid accountId, shelf, year, and page before calling queries or catalog', async () => {
    const badId = await useCase.execute({ accountId: 'not-a-uuid', page: 1 });
    expect(badId.isFailure).toBe(true);
    expect(badId.errors).toEqual(['INVALID_ID']);

    const badShelf = await useCase.execute({
      accountId: ACCOUNT_ID,
      shelf: 'bogus' as DisplayedShelf,
      page: 1,
    });
    expect(badShelf.isFailure).toBe(true);
    expect(badShelf.errors).toEqual([LibraryErrors.SHELF_INVALID]);

    for (const invalidYear of [0, -1, 999, 10000, 2026.5, Number.NaN]) {
      const badYear = await useCase.execute({ accountId: ACCOUNT_ID, year: invalidYear, page: 1 });
      expect(badYear.isFailure).toBe(true);
      expect(badYear.errors).toEqual(['INVALID_PARTIAL_DATE']);
    }

    for (const invalidPage of [0, -2, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const badPage = await useCase.execute({ accountId: ACCOUNT_ID, page: invalidPage });
      expect(badPage.isFailure).toBe(true);
      expect(badPage.errors).toEqual(['INVALID_POSITIVE_INTEGER']);
    }

    expect(rows.calls).toEqual([]);
    expect(works.calls).toEqual([]);
  });

  test('propagates books query and catalog query failures', async () => {
    rows.failWith = 'BOOKS_QUERY_FAILED';
    const queryFailed = await useCase.execute({ accountId: ACCOUNT_ID, page: 1 });
    expect(queryFailed.isFailure).toBe(true);
    expect(queryFailed.errors).toEqual(['BOOKS_QUERY_FAILED']);
    expect(works.calls).toEqual([]);

    rows.failWith = undefined;
    rows.rows = makeRows({
      items: [{ bookId: BOOK_1, workId: WORK_A, displayedShelf: DisplayedShelf.TO_READ }],
      total: 1,
    });
    works.failWith = 'CATALOG_UNAVAILABLE';
    const catalogFailed = await useCase.execute({ accountId: ACCOUNT_ID, page: 1 });
    expect(catalogFailed.isFailure).toBe(true);
    expect(catalogFailed.errors).toEqual(['CATALOG_UNAVAILABLE']);
  });
});
