import type { WorkSummaryDTO } from '@literaclubs/catalog';
import {
  DisplayedShelf,
  GetLibraryShelves,
  type LibraryBookCardRowDTO,
  type LibraryShelvesRowsDTO,
} from '../../../../index';
import { FakeLibraryShelvesQuery } from '../mock/fake-library-shelves.query';
import { FakeWorkSummariesQuery } from '../mock/fake-work-summaries.query';

const ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
const WORK_A = '22222222-2222-4222-8222-222222222221';
const WORK_B = '22222222-2222-4222-8222-222222222222';
const WORK_C = '22222222-2222-4222-8222-222222222223';
const WORK_MISSING = '22222222-2222-4222-8222-222222222299';

const BOOK_1 = '33333333-3333-4333-8333-333333333331';
const BOOK_2 = '33333333-3333-4333-8333-333333333332';
const BOOK_3 = '33333333-3333-4333-8333-333333333333';
const BOOK_4 = '33333333-3333-4333-8333-333333333334';
const READING_1 = '44444444-4444-4444-8444-444444444441';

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

function makeRows(overrides: Partial<LibraryShelvesRowsDTO> = {}): LibraryShelvesRowsDTO {
  return {
    reading: [],
    toReadSample: [],
    recentFinished: [],
    counts: { ...EMPTY_COUNTS },
    finishedThisYear: 0,
    year: 2026,
    ...overrides,
  };
}

describe('GetLibraryShelves', () => {
  let rows: FakeLibraryShelvesQuery;
  let works: FakeWorkSummariesQuery;
  let useCase: GetLibraryShelves;

  beforeEach(() => {
    rows = new FakeLibraryShelvesQuery();
    works = new FakeWorkSummariesQuery();
    useCase = new GetLibraryShelves(rows, works);
  });

  test('joins catalog title, authors and default edition cover onto shelf cards', async () => {
    const readingCard: LibraryBookCardRowDTO = {
      bookId: BOOK_1,
      workId: WORK_A,
      displayedShelf: DisplayedShelf.READING,
      openReadingId: READING_1,
      reading: {
        readingId: READING_1,
        number: 2,
        progress: { kind: 'page', value: 84 },
        totalPages: 250,
        startedOn: '2026-11-10',
        statusChangedAt: '2026-11-10T10:00:00.000Z',
      },
    };
    const toReadCard: LibraryBookCardRowDTO = {
      bookId: BOOK_2,
      workId: WORK_B,
      displayedShelf: DisplayedShelf.TO_READ,
    };
    const finishedCard: LibraryBookCardRowDTO = {
      bookId: BOOK_3,
      workId: WORK_C,
      displayedShelf: DisplayedShelf.FINISHED,
      finishedOn: '2026-10',
    };

    const counts = {
      ...EMPTY_COUNTS,
      [DisplayedShelf.READING]: 1,
      [DisplayedShelf.PAUSED]: 2,
      [DisplayedShelf.TO_READ]: 4,
      [DisplayedShelf.FINISHED]: 7,
    };

    rows.rows = makeRows({
      reading: [readingCard],
      toReadSample: [toReadCard],
      recentFinished: [finishedCard],
      counts,
      finishedThisYear: 5,
      year: 2026,
    });

    works.add(makeWork(WORK_A, { title: 'Torto Arado', authors: ['Itamar Vieira Junior'] }));
    works.add(
      makeWork(WORK_B, {
        title: 'A Hora da Estrela',
        authors: ['Clarice Lispector'],
        defaultEdition: null,
      }),
    );
    works.add(
      makeWork(WORK_C, {
        title: 'Vidas Secas',
        authors: ['Graciliano Ramos', 'Prefaciador'],
        defaultEdition: { editionId: '55555555-5555-4555-8555-555555555552' },
      }),
    );

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 });

    expect(out.isOk).toBe(true);
    expect(rows.calls).toEqual([{ accountId: ACCOUNT_ID, year: 2026 }]);
    expect(works.calls).toEqual([[WORK_A, WORK_B, WORK_C]]);
    expect(out.instance).toEqual({
      reading: [
        {
          ...readingCard,
          title: 'Torto Arado',
          authors: ['Itamar Vieira Junior'],
          coverUrl: 'https://covers.example/1.jpg',
        },
      ],
      toReadSample: [
        {
          ...toReadCard,
          title: 'A Hora da Estrela',
          authors: ['Clarice Lispector'],
          coverUrl: undefined,
        },
      ],
      recentFinished: [
        {
          ...finishedCard,
          title: 'Vidas Secas',
          authors: ['Graciliano Ramos', 'Prefaciador'],
          coverUrl: undefined,
        },
      ],
      counts,
      finishedThisYear: 5,
      year: 2026,
    });
  });

  test('deduplicates workIds across shelves and drops cards whose work the catalog no longer answers', async () => {
    rows.rows = makeRows({
      reading: [
        {
          bookId: BOOK_1,
          workId: WORK_A,
          displayedShelf: DisplayedShelf.READING,
          reading: {
            readingId: READING_1,
            number: 1,
            startedOn: '2026-11-01',
            statusChangedAt: '2026-11-01T00:00:00.000Z',
          },
        },
        {
          bookId: BOOK_2,
          workId: WORK_MISSING,
          displayedShelf: DisplayedShelf.READING,
          reading: {
            readingId: '44444444-4444-4444-8444-444444444442',
            number: 1,
            startedOn: '2026-11-02',
            statusChangedAt: '2026-11-02T00:00:00.000Z',
          },
        },
      ],
      toReadSample: [
        { bookId: BOOK_3, workId: WORK_MISSING, displayedShelf: DisplayedShelf.TO_READ },
        { bookId: BOOK_4, workId: WORK_A, displayedShelf: DisplayedShelf.TO_READ },
      ],
      recentFinished: [{ bookId: BOOK_4, workId: WORK_MISSING, displayedShelf: DisplayedShelf.FINISHED }],
      counts: { ...EMPTY_COUNTS, [DisplayedShelf.READING]: 2, [DisplayedShelf.TO_READ]: 2 },
    });

    works.add(makeWork(WORK_A, { title: 'Dom Casmurro', authors: ['Machado de Assis'] }));

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 });

    expect(out.isOk).toBe(true);
    expect(works.calls).toEqual([[WORK_A, WORK_MISSING]]);
    expect(out.instance.reading.map((card) => card.bookId)).toEqual([BOOK_1]);
    expect(out.instance.toReadSample.map((card) => card.bookId)).toEqual([BOOK_4]);
    expect(out.instance.recentFinished).toEqual([]);
  });

  test('skips querying the catalog when all shelf lists are empty', async () => {
    const counts = { ...EMPTY_COUNTS, [DisplayedShelf.PAUSED]: 1, [DisplayedShelf.WISHLIST]: 3 };
    rows.rows = makeRows({ counts, finishedThisYear: 0, year: 2026 });

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 });

    expect(out.isOk).toBe(true);
    expect(works.calls).toEqual([]);
    expect(out.instance).toEqual({
      reading: [],
      toReadSample: [],
      recentFinished: [],
      counts,
      finishedThisYear: 0,
      year: 2026,
    });
  });

  test('rejects invalid accountId before querying rows or catalog', async () => {
    const out = await useCase.execute({ accountId: 'not-a-uuid', year: 2026 });

    expect(out.isFailure).toBe(true);
    expect(out.errors).toEqual(['INVALID_ID']);
    expect(rows.calls).toEqual([]);
    expect(works.calls).toEqual([]);
  });

  test('propagates shelves query failure without calling catalog', async () => {
    rows.failWith = 'SHELVES_QUERY_FAILED';

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 });

    expect(out.isFailure).toBe(true);
    expect(out.errors).toEqual(['SHELVES_QUERY_FAILED']);
    expect(works.calls).toEqual([]);
  });

  test('propagates catalog work summaries failure', async () => {
    rows.rows = makeRows({
      toReadSample: [{ bookId: BOOK_1, workId: WORK_A, displayedShelf: DisplayedShelf.TO_READ }],
    });
    works.failWith = 'CATALOG_UNAVAILABLE';

    const out = await useCase.execute({ accountId: ACCOUNT_ID, year: 2026 });

    expect(out.isFailure).toBe(true);
    expect(out.errors).toEqual(['CATALOG_UNAVAILABLE']);
  });
});
