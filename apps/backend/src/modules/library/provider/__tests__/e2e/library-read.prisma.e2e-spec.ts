import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import {
  DisplayedShelf,
  LIBRARY_BOOKS_PAGE_SIZE,
  LibraryItem,
  RECENT_FINISHED_SIZE,
  Reading,
  ReadingStatus,
  Shelf,
  TO_READ_SAMPLE_SIZE,
  Visibility,
} from '@literaclubs/library';
import { PartialDateErrors } from '@literaclubs/shared';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { LibraryItemPrisma } from '../../library-item.prisma';
import {
  BookPagePrisma,
  FinishedReadingsCountPrisma,
  LibraryBooksPrisma,
  LibraryShelvesPrisma,
  OwnedWorksPrisma,
} from '../../library-read.prisma';

// Needs Postgres with the migrations applied. Every record gets random UUIDs and the suite deletes only the ids it created.
describe('Library read queries (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repo: LibraryItemPrisma;
  let shelves: LibraryShelvesPrisma;
  let booksQuery: LibraryBooksPrisma;
  let owned: OwnedWorksPrisma;
  let count: FinishedReadingsCountPrisma;
  let bookPage: BookPagePrisma;
  const itemIds: string[] = [];

  const track = (item: LibraryItem): LibraryItem => {
    itemIds.push(item.id);
    return item;
  };

  const makeReading = (
    overrides: Partial<Parameters<typeof Reading.create>[0]> = {},
  ): Reading => {
    const now = new Date('2026-04-01T12:00:00.000Z');
    return Reading.create({
      id: randomUUID(),
      status: ReadingStatus.FINISHED,
      ratingVisibility: Visibility.PRIVATE,
      createdAt: now,
      updatedAt: now,
      statusChangedAt: now,
      ...overrides,
    });
  };

  const makeBook = (
    overrides: Partial<Parameters<typeof LibraryItem.create>[0]> = {},
  ): LibraryItem => {
    const now = new Date('2026-04-01T12:00:00.000Z');
    return LibraryItem.create({
      id: randomUUID(),
      accountId: randomUUID(),
      workId: randomUUID(),
      shelf: undefined,
      readings: [makeReading()],
      createdAt: now,
      updatedAt: now,
      ...overrides,
    });
  };

  const persist = async (item: LibraryItem): Promise<LibraryItem> => {
    track(item);
    const created = await repo.create(item);
    expect(created.errors).toBeFalsy();
    return item;
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [
        LibraryItemPrisma,
        LibraryShelvesPrisma,
        LibraryBooksPrisma,
        OwnedWorksPrisma,
        FinishedReadingsCountPrisma,
        BookPagePrisma,
      ],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repo = moduleRef.get(LibraryItemPrisma);
    shelves = moduleRef.get(LibraryShelvesPrisma);
    booksQuery = moduleRef.get(LibraryBooksPrisma);
    owned = moduleRef.get(OwnedWorksPrisma);
    count = moduleRef.get(FinishedReadingsCountPrisma);
    bookPage = moduleRef.get(BookPagePrisma);
  });

  afterAll(async () => {
    await prisma.client.libraryItem.deleteMany({
      where: { id: { in: itemIds } },
    });
    await moduleRef.close();
  });

  test('finished count per year: rereads count, undated and other years do not', async () => {
    const account = randomUUID();
    const otherAccount = randomUUID();

    // Book A: two finished readings in 2026 (day + month precision reread)
    await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            startedOn: '2026-03-01',
            finishedOn: '2026-03-10',
          }),
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2026-11',
          }),
        ],
      }),
    );

    // Book B: year-boundary 2025-12-31
    await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2025-12-31',
          }),
        ],
      }),
    );

    // Book C: undated finished reading
    await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
          }),
        ],
      }),
    );

    // Book D: month precision at start of 2026 (stored as 2026-01-01)
    await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2026-01',
          }),
        ],
      }),
    );

    // Book E: abandoned and open reading in 2026 do not count
    await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.ABANDONED,
            startedOn: '2026-02-01',
          }),
          makeReading({
            status: ReadingStatus.READING,
            startedOn: '2026-05-01',
          }),
        ],
      }),
    );

    // Another account's finished reading in 2026 does not count
    await persist(
      makeBook({
        accountId: otherAccount,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2026-06-01',
          }),
        ],
      }),
    );

    expect((await count.execute(account, 2026)).instance).toBe(3);
    expect((await count.execute(account, 2025)).instance).toBe(1);
    expect((await count.execute(account, 2024)).instance).toBe(0);
  });

  test('owned works answers only the asked ids of this account with displayedShelf and hasFinishedReading', async () => {
    const account = randomUUID();
    const otherAccount = randomUUID();

    const toReadOnly = await persist(
      makeBook({
        accountId: account,
        shelf: Shelf.TO_READ,
        readings: [],
      }),
    );
    const toReadWithPast = await persist(
      makeBook({
        accountId: account,
        shelf: Shelf.TO_READ,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2024-05',
          }),
        ],
      }),
    );
    const rereading = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2025-01-10',
          }),
          makeReading({
            status: ReadingStatus.READING,
            startedOn: '2026-10-01',
          }),
        ],
      }),
    );
    const abandonedAfterFinish = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            startedOn: '2023-01-01',
            finishedOn: '2023-01-20',
          }),
          makeReading({
            status: ReadingStatus.ABANDONED,
            startedOn: '2025-03-01',
          }),
        ],
      }),
    );
    const otherAccountBook = await persist(
      makeBook({
        accountId: otherAccount,
        shelf: Shelf.WISHLIST,
        readings: [],
      }),
    );

    const unownedWork = randomUUID();
    const result = await owned.execute(account, [
      toReadOnly.workId,
      toReadWithPast.workId,
      rereading.workId,
      abandonedAfterFinish.workId,
      otherAccountBook.workId,
      unownedWork,
    ]);

    expect(result.isOk).toBe(true);
    const byWork = new Map(result.instance.map((row) => [row.workId, row]));
    expect(byWork.size).toBe(4);
    expect(byWork.get(toReadOnly.workId)).toEqual({
      workId: toReadOnly.workId,
      bookId: toReadOnly.id,
      displayedShelf: DisplayedShelf.TO_READ,
      hasFinishedReading: false,
    });
    expect(byWork.get(toReadWithPast.workId)).toEqual({
      workId: toReadWithPast.workId,
      bookId: toReadWithPast.id,
      displayedShelf: DisplayedShelf.TO_READ,
      hasFinishedReading: true,
    });
    expect(byWork.get(rereading.workId)).toEqual({
      workId: rereading.workId,
      bookId: rereading.id,
      displayedShelf: DisplayedShelf.READING,
      hasFinishedReading: true,
    });
    expect(byWork.get(abandonedAfterFinish.workId)).toEqual({
      workId: abandonedAfterFinish.workId,
      bookId: abandonedAfterFinish.id,
      displayedShelf: DisplayedShelf.ABANDONED,
      hasFinishedReading: true,
    });

    expect((await owned.execute(account, [])).instance).toEqual([]);
  });

  test('SQL displayedShelf matches LibraryItem.displayedShelf across all 6 shelves and counts', async () => {
    const account = randomUUID();

    // 1. reading (with prior undated finished reading -> number 2)
    const readingBook = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
          }),
          makeReading({
            status: ReadingStatus.READING,
            startedOn: '2026-10-01',
          }),
        ],
      }),
    );

    // 2. paused
    const pausedBook = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.PAUSED,
            startedOn: '2026-09-01',
          }),
        ],
      }),
    );

    // 3. to_read (with a past finished reading -> shelf takes precedence over closed reading)
    const toReadBook = await persist(
      makeBook({
        accountId: account,
        shelf: Shelf.TO_READ,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2025-07-01',
          }),
        ],
      }),
    );

    // 4. wishlist
    const wishlistBook = await persist(
      makeBook({
        accountId: account,
        shelf: Shelf.WISHLIST,
        readings: [],
      }),
    );

    // 5. finished (later than an earlier abandoned reading)
    const finishedBook = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.ABANDONED,
            startedOn: '2023-01-01',
          }),
          makeReading({
            status: ReadingStatus.FINISHED,
            startedOn: '2026-02-01',
            finishedOn: '2026-02-15',
          }),
        ],
      }),
    );

    // 6. abandoned (two undated readings: finished earlier, abandoned later by createdAt)
    const abandonedBook = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            createdAt: new Date('2026-01-01T00:00:00.000Z'),
            statusChangedAt: new Date('2026-01-01T00:00:00.000Z'),
          }),
          makeReading({
            status: ReadingStatus.ABANDONED,
            createdAt: new Date('2026-02-01T00:00:00.000Z'),
            statusChangedAt: new Date('2026-02-01T00:00:00.000Z'),
          }),
        ],
      }),
    );

    // 7. tie-break by id when two undated readings share the exact same createdAt
    const tieTime = new Date('2026-03-01T00:00:00.000Z');
    const tieAbandonedBook = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            id: '00000000-0000-4000-8000-000000000001',
            status: ReadingStatus.FINISHED,
            createdAt: tieTime,
            statusChangedAt: tieTime,
          }),
          makeReading({
            id: '00000000-0000-4000-8000-000000000002',
            status: ReadingStatus.ABANDONED,
            createdAt: tieTime,
            statusChangedAt: tieTime,
          }),
        ],
      }),
    );

    const allBooks = [
      readingBook,
      pausedBook,
      toReadBook,
      wishlistBook,
      finishedBook,
      abandonedBook,
      tieAbandonedBook,
    ];

    const ownership = await owned.execute(
      account,
      allBooks.map((book) => book.workId),
    );
    expect(ownership.isOk).toBe(true);
    const sqlShelfByWork = new Map(
      ownership.instance.map((entry) => [entry.workId, entry.displayedShelf]),
    );
    for (const book of allBooks) {
      expect(sqlShelfByWork.get(book.workId)).toBe(book.displayedShelf);
    }

    const shelvesResult = await shelves.execute(account, 2026);
    expect(shelvesResult.isOk).toBe(true);
    expect(shelvesResult.instance.counts).toEqual({
      [DisplayedShelf.READING]: 1,
      [DisplayedShelf.PAUSED]: 1,
      [DisplayedShelf.TO_READ]: 1,
      [DisplayedShelf.WISHLIST]: 1,
      [DisplayedShelf.FINISHED]: 1,
      [DisplayedShelf.ABANDONED]: 2,
    });
    expect(shelvesResult.instance.reading).toHaveLength(1);
    expect(shelvesResult.instance.reading[0]?.bookId).toBe(readingBook.id);
    expect(shelvesResult.instance.reading[0]?.reading?.number).toBe(2);
    expect(shelvesResult.instance.finishedThisYear).toBe(1);
    expect(shelvesResult.instance.year).toBe(2026);
  });

  test('shelves lists respect filters, ordering, limits, reading numbers, and empty defaults', async () => {
    const emptyAccount = randomUUID();
    const emptyShelves = await shelves.execute(emptyAccount, 2026);
    expect(emptyShelves.isOk).toBe(true);
    expect(emptyShelves.instance).toEqual({
      reading: [],
      toReadSample: [],
      recentFinished: [],
      counts: {
        [DisplayedShelf.READING]: 0,
        [DisplayedShelf.PAUSED]: 0,
        [DisplayedShelf.TO_READ]: 0,
        [DisplayedShelf.WISHLIST]: 0,
        [DisplayedShelf.FINISHED]: 0,
        [DisplayedShelf.ABANDONED]: 0,
      },
      finishedThisYear: 0,
      year: 2026,
    });

    const account = randomUUID();

    // Reading books: ordered by statusChangedAt DESC; reading numbers match LibraryItem.numberOf
    const olderChangedReading = makeReading({
      status: ReadingStatus.READING,
      startedOn: '2026-10-01',
      totalPages: 320,
      progress: { kind: 'page', value: 120 },
      statusChangedAt: new Date('2026-10-05T10:00:00.000Z'),
      updatedAt: new Date('2026-12-07T10:00:00.000Z'),
    });
    const bookReading1 = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            startedOn: '2024-01-01',
            finishedOn: '2024-02-01',
          }),
          olderChangedReading,
        ],
      }),
    );

    const newerChangedReading = makeReading({
      status: ReadingStatus.READING,
      startedOn: '2026-11',
      statusChangedAt: new Date('2026-11-15T12:00:00.000Z'),
      updatedAt: new Date('2026-11-15T12:00:00.000Z'),
    });
    const bookReading2 = await persist(
      makeBook({
        accountId: account,
        readings: [newerChangedReading],
      }),
    );

    const midChangedReading = makeReading({
      status: ReadingStatus.READING,
      startedOn: '2026-10-15',
      progress: { kind: 'percent', value: 45 },
      statusChangedAt: new Date('2026-10-20T12:00:00.000Z'),
      updatedAt: new Date('2026-10-20T12:00:00.000Z'),
    });
    const bookReading3 = await persist(
      makeBook({
        accountId: account,
        readings: [midChangedReading],
      }),
    );

    // Paused book must NOT appear in reading list
    await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.PAUSED,
            startedOn: '2026-08-01',
            statusChangedAt: new Date('2026-12-06T00:00:00.000Z'),
          }),
        ],
      }),
    );

    // 7 to_read books -> sample keeps latest 6 by updatedAt DESC
    const toReadBooks: LibraryItem[] = [];
    for (let i = 1; i <= TO_READ_SAMPLE_SIZE + 1; i += 1) {
      toReadBooks.push(
        await persist(
          makeBook({
            accountId: account,
            shelf: Shelf.TO_READ,
            readings: [],
            updatedAt: new Date(`2026-06-0${i}T12:00:00.000Z`),
          }),
        ),
      );
    }

    // 7 finished books -> recentFinished keeps latest 6 by finishedOn DESC NULLS LAST, statusChangedAt DESC
    const finUndated = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            statusChangedAt: new Date('2026-12-07T00:00:00.000Z'),
          }),
        ],
      }),
    );
    const finOld = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2025-05-01',
            statusChangedAt: new Date('2025-05-01T10:00:00.000Z'),
          }),
        ],
      }),
    );
    const finTieEarlier = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2026-10',
            statusChangedAt: new Date('2026-10-02T10:00:00.000Z'),
          }),
        ],
      }),
    );
    const finTieLater = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2026-10-01',
            statusChangedAt: new Date('2026-10-05T10:00:00.000Z'),
          }),
        ],
      }),
    );
    const finMid1 = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2026-08-20',
            statusChangedAt: new Date('2026-08-20T10:00:00.000Z'),
          }),
        ],
      }),
    );
    const finMid2 = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2026-09-15',
            statusChangedAt: new Date('2026-09-15T10:00:00.000Z'),
          }),
        ],
      }),
    );
    const finLatest = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2026-11-28',
            statusChangedAt: new Date('2026-11-28T10:00:00.000Z'),
          }),
        ],
      }),
    );

    const res = await shelves.execute(account, 2026);
    expect(res.isOk).toBe(true);
    const data = res.instance;

    expect(data.reading).toEqual([
      {
        bookId: bookReading2.id,
        workId: bookReading2.workId,
        displayedShelf: DisplayedShelf.READING,
        openReadingId: newerChangedReading.id,
        reading: {
          readingId: newerChangedReading.id,
          number: bookReading2.numberOf(newerChangedReading.id),
          progress: undefined,
          totalPages: undefined,
          startedOn: '2026-11',
          statusChangedAt: '2026-11-15T12:00:00.000Z',
        },
      },
      {
        bookId: bookReading3.id,
        workId: bookReading3.workId,
        displayedShelf: DisplayedShelf.READING,
        openReadingId: midChangedReading.id,
        reading: {
          readingId: midChangedReading.id,
          number: bookReading3.numberOf(midChangedReading.id),
          progress: { kind: 'percent', value: 45 },
          totalPages: undefined,
          startedOn: '2026-10-15',
          statusChangedAt: '2026-10-20T12:00:00.000Z',
        },
      },
      {
        bookId: bookReading1.id,
        workId: bookReading1.workId,
        displayedShelf: DisplayedShelf.READING,
        openReadingId: olderChangedReading.id,
        reading: {
          readingId: olderChangedReading.id,
          number: bookReading1.numberOf(olderChangedReading.id),
          progress: { kind: 'page', value: 120 },
          totalPages: 320,
          startedOn: '2026-10-01',
          statusChangedAt: '2026-10-05T10:00:00.000Z',
        },
      },
    ]);

    expect(data.toReadSample).toHaveLength(TO_READ_SAMPLE_SIZE);
    expect(data.toReadSample.map((card) => card.bookId)).toEqual(
      toReadBooks
        .slice(1)
        .reverse()
        .map((book) => book.id),
    );

    expect(data.recentFinished).toHaveLength(RECENT_FINISHED_SIZE);
    expect(
      data.recentFinished.map((card) => [card.bookId, card.finishedOn]),
    ).toEqual([
      [finLatest.id, '2026-11-28'],
      [finTieLater.id, '2026-10-01'],
      [finTieEarlier.id, '2026-10'],
      [finMid2.id, '2026-09-15'],
      [finMid1.id, '2026-08-20'],
      [finOld.id, '2025-05-01'],
    ]);
    expect(
      data.recentFinished.some((card) => card.bookId === finUndated.id),
    ).toBe(false);

    // Confirm undated finished book is included in recentFinished when fewer than 6 dated exist, and sorts LAST
    const undatedOnlyAccount = randomUUID();
    const datedFirst = await persist(
      makeBook({
        accountId: undatedOnlyAccount,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2024-01-10',
            statusChangedAt: new Date('2024-01-10T00:00:00.000Z'),
          }),
        ],
      }),
    );
    const undatedNewestChange = await persist(
      makeBook({
        accountId: undatedOnlyAccount,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            statusChangedAt: new Date('2026-12-07T00:00:00.000Z'),
          }),
        ],
      }),
    );
    const undatedRes = await shelves.execute(undatedOnlyAccount, 2026);
    expect(undatedRes.instance.recentFinished).toEqual([
      {
        bookId: datedFirst.id,
        workId: datedFirst.workId,
        displayedShelf: DisplayedShelf.FINISHED,
        finishedOn: '2024-01-10',
      },
      {
        bookId: undatedNewestChange.id,
        workId: undatedNewestChange.workId,
        displayedShelf: DisplayedShelf.FINISHED,
        finishedOn: undefined,
      },
    ]);
  });

  test('library books: paging, shelf filters, reading details on reading/paused, counts, and years', async () => {
    const emptyAccount = randomUUID();
    const emptyRes = await booksQuery.execute({
      accountId: emptyAccount,
      page: 1,
      pageSize: LIBRARY_BOOKS_PAGE_SIZE,
    });
    expect(emptyRes.isOk).toBe(true);
    expect(emptyRes.instance).toEqual({
      items: [],
      page: 1,
      pageSize: LIBRARY_BOOKS_PAGE_SIZE,
      total: 0,
      counts: {
        [DisplayedShelf.READING]: 0,
        [DisplayedShelf.PAUSED]: 0,
        [DisplayedShelf.TO_READ]: 0,
        [DisplayedShelf.WISHLIST]: 0,
        [DisplayedShelf.FINISHED]: 0,
        [DisplayedShelf.ABANDONED]: 0,
      },
      years: [],
    });
    expect('finishedInYear' in emptyRes.instance).toBe(false);

    const account = randomUUID();
    const otherAccount = randomUUID();

    // Another account's finished book should never leak into counts, items, or years
    await persist(
      makeBook({
        accountId: otherAccount,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2022-05-01',
          }),
        ],
      }),
    );

    const openReading = makeReading({
      status: ReadingStatus.READING,
      startedOn: '2026-11-01',
      totalPages: 300,
      progress: { kind: 'page', value: 75 },
      statusChangedAt: new Date('2026-11-02T10:00:00.000Z'),
    });
    const readingBook = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2024-03-10',
          }),
          openReading,
        ],
        updatedAt: new Date('2026-12-06T12:00:00.000Z'),
      }),
    );

    const pausedReading = makeReading({
      status: ReadingStatus.PAUSED,
      startedOn: '2026-09-10',
      totalPages: 448,
      progress: { kind: 'page', value: 112 },
      statusChangedAt: new Date('2026-10-01T15:00:00.000Z'),
    });
    const pausedBook = await persist(
      makeBook({
        accountId: account,
        readings: [pausedReading],
        updatedAt: new Date('2026-12-05T12:00:00.000Z'),
      }),
    );

    // to_read with a past finished reading -> must NOT expose finishedOn while on to_read
    const toReadBook = await persist(
      makeBook({
        accountId: account,
        shelf: Shelf.TO_READ,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2025-07-01',
          }),
        ],
        updatedAt: new Date('2026-12-04T12:00:00.000Z'),
      }),
    );

    const wishlistBook = await persist(
      makeBook({
        accountId: account,
        shelf: Shelf.WISHLIST,
        readings: [],
        updatedAt: new Date('2026-12-03T12:00:00.000Z'),
      }),
    );

    const finishedDatedBook = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2026-08',
          }),
        ],
        updatedAt: new Date('2026-12-02T12:00:00.000Z'),
      }),
    );

    const finishedUndatedBook = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
          }),
        ],
        updatedAt: new Date('2026-12-01T12:00:00.000Z'),
      }),
    );

    const abandonedBook = await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.ABANDONED,
            startedOn: '2026-04-01',
            progress: { kind: 'percent', value: 30 },
          }),
        ],
        updatedAt: new Date('2026-11-30T12:00:00.000Z'),
      }),
    );

    // Fix updatedAt directly on library_item since Prisma @updatedAt overwrites on create/update
    const datedItems: Array<[LibraryItem, string]> = [
      [readingBook, '2026-12-06T12:00:00.000Z'],
      [pausedBook, '2026-12-05T12:00:00.000Z'],
      [toReadBook, '2026-12-04T12:00:00.000Z'],
      [wishlistBook, '2026-12-03T12:00:00.000Z'],
      [finishedDatedBook, '2026-12-02T12:00:00.000Z'],
      [finishedUndatedBook, '2026-12-01T12:00:00.000Z'],
      [abandonedBook, '2026-11-30T12:00:00.000Z'],
    ];
    for (const [book, timestamp] of datedItems) {
      await prisma.client
        .$executeRaw`UPDATE library_item SET updated_at = ${new Date(timestamp)} WHERE id = ${book.id}`;
    }

    const expectedCounts = {
      [DisplayedShelf.READING]: 1,
      [DisplayedShelf.PAUSED]: 1,
      [DisplayedShelf.TO_READ]: 1,
      [DisplayedShelf.WISHLIST]: 1,
      [DisplayedShelf.FINISHED]: 2,
      [DisplayedShelf.ABANDONED]: 1,
    };

    // Paging without shelf or year
    const page1 = await booksQuery.execute({
      accountId: account,
      page: 1,
      pageSize: 3,
    });
    expect(page1.isOk).toBe(true);
    expect(page1.instance.total).toBe(7);
    expect(page1.instance.page).toBe(1);
    expect(page1.instance.pageSize).toBe(3);
    expect(page1.instance.counts).toEqual(expectedCounts);
    expect(page1.instance.years).toEqual([2026, 2025, 2024]);
    expect(page1.instance.finishedInYear).toBeUndefined();
    expect(page1.instance.items).toEqual([
      {
        bookId: readingBook.id,
        workId: readingBook.workId,
        displayedShelf: DisplayedShelf.READING,
        openReadingId: openReading.id,
        reading: {
          readingId: openReading.id,
          number: 2,
          progress: { kind: 'page', value: 75 },
          totalPages: 300,
          startedOn: '2026-11-01',
          statusChangedAt: '2026-11-02T10:00:00.000Z',
        },
      },
      {
        bookId: pausedBook.id,
        workId: pausedBook.workId,
        displayedShelf: DisplayedShelf.PAUSED,
        openReadingId: pausedReading.id,
        reading: {
          readingId: pausedReading.id,
          number: 1,
          progress: { kind: 'page', value: 112 },
          totalPages: 448,
          startedOn: '2026-09-10',
          statusChangedAt: '2026-10-01T15:00:00.000Z',
        },
      },
      {
        bookId: toReadBook.id,
        workId: toReadBook.workId,
        displayedShelf: DisplayedShelf.TO_READ,
      },
    ]);

    const page2 = await booksQuery.execute({
      accountId: account,
      page: 2,
      pageSize: 3,
    });
    expect(page2.instance.items.map((item) => item.bookId)).toEqual([
      wishlistBook.id,
      finishedDatedBook.id,
      finishedUndatedBook.id,
    ]);
    expect(page2.instance.items[1]?.finishedOn).toBe('2026-08');
    expect(page2.instance.items[2]?.finishedOn).toBeUndefined();

    const page3 = await booksQuery.execute({
      accountId: account,
      page: 3,
      pageSize: 3,
    });
    expect(page3.instance.items).toEqual([
      {
        bookId: abandonedBook.id,
        workId: abandonedBook.workId,
        displayedShelf: DisplayedShelf.ABANDONED,
      },
    ]);

    const page4 = await booksQuery.execute({
      accountId: account,
      page: 4,
      pageSize: 3,
    });
    expect(page4.instance.items).toEqual([]);
    expect(page4.instance.total).toBe(7);

    // Filter per every DisplayedShelf keeps full counts and years
    const expectedByShelf: Record<DisplayedShelf, string[]> = {
      [DisplayedShelf.READING]: [readingBook.id],
      [DisplayedShelf.PAUSED]: [pausedBook.id],
      [DisplayedShelf.TO_READ]: [toReadBook.id],
      [DisplayedShelf.WISHLIST]: [wishlistBook.id],
      [DisplayedShelf.FINISHED]: [finishedDatedBook.id, finishedUndatedBook.id],
      [DisplayedShelf.ABANDONED]: [abandonedBook.id],
    };
    for (const shelf of Object.values(DisplayedShelf)) {
      const shelfRes = await booksQuery.execute({
        accountId: account,
        shelf,
        page: 1,
        pageSize: LIBRARY_BOOKS_PAGE_SIZE,
      });
      expect(shelfRes.isOk).toBe(true);
      expect(shelfRes.instance.items.map((item) => item.bookId)).toEqual(
        expectedByShelf[shelf],
      );
      expect(shelfRes.instance.total).toBe(expectedByShelf[shelf].length);
      expect(shelfRes.instance.counts).toEqual(expectedCounts);
      expect(shelfRes.instance.years).toEqual([2026, 2025, 2024]);
    }
  });

  test('library books by year: rereads appear twice, year boundaries hold, and finishedInYear matches CountFinishedReadingsQuery', async () => {
    const account = randomUUID();
    const otherAccount = randomUUID();

    // Reread twice in 2026 (reread 2026-11 month precision, first 2026-03-10 day precision)
    const first2026 = makeReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2026-03-01',
      finishedOn: '2026-03-10',
      totalPages: 220,
      progress: { kind: 'page', value: 220 },
      statusChangedAt: new Date('2026-03-10T10:00:00.000Z'),
    });
    const second2026 = makeReading({
      status: ReadingStatus.FINISHED,
      finishedOn: '2026-11',
      progress: { kind: 'percent', value: 100 },
      statusChangedAt: new Date('2026-11-20T10:00:00.000Z'),
    });
    const rereadTwiceBook = await persist(
      makeBook({
        accountId: account,
        readings: [first2026, second2026],
      }),
    );

    // Finished 2026-01 (month precision boundary) and currently being reread (displayedShelf = READING)
    const jan2026 = makeReading({
      status: ReadingStatus.FINISHED,
      finishedOn: '2026-01',
      statusChangedAt: new Date('2026-01-31T10:00:00.000Z'),
    });
    const activeReread = makeReading({
      status: ReadingStatus.READING,
      startedOn: '2026-12-01',
    });
    const currentlyRereadingBook = await persist(
      makeBook({
        accountId: account,
        readings: [jan2026, activeReread],
      }),
    );

    // 2025-12-31 boundary + undated finished reading + abandoned reading
    await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2025-12-31',
          }),
        ],
      }),
    );
    await persist(
      makeBook({
        accountId: account,
        readings: [makeReading({ status: ReadingStatus.FINISHED })],
      }),
    );
    await persist(
      makeBook({
        accountId: account,
        readings: [
          makeReading({
            status: ReadingStatus.ABANDONED,
            startedOn: '2026-06-01',
          }),
        ],
      }),
    );
    await persist(
      makeBook({
        accountId: otherAccount,
        readings: [
          makeReading({
            status: ReadingStatus.FINISHED,
            finishedOn: '2026-07-01',
          }),
        ],
      }),
    );

    const expectedCount2026 = (await count.execute(account, 2026)).instance;
    expect(expectedCount2026).toBe(3);

    const yearRes = await booksQuery.execute({
      accountId: account,
      year: 2026,
      page: 1,
      pageSize: 2,
    });
    expect(yearRes.isOk).toBe(true);
    expect(yearRes.instance.total).toBe(expectedCount2026);
    expect(yearRes.instance.finishedInYear).toBe(expectedCount2026);
    expect(yearRes.instance.years).toEqual([2026, 2025]);
    expect(yearRes.instance.items).toEqual([
      {
        bookId: rereadTwiceBook.id,
        workId: rereadTwiceBook.workId,
        displayedShelf: DisplayedShelf.FINISHED,
        finishedOn: '2026-11',
        reading: {
          readingId: second2026.id,
          number: 2,
          progress: { kind: 'percent', value: 100 },
          totalPages: undefined,
          startedOn: undefined,
          statusChangedAt: '2026-11-20T10:00:00.000Z',
        },
      },
      {
        bookId: rereadTwiceBook.id,
        workId: rereadTwiceBook.workId,
        displayedShelf: DisplayedShelf.FINISHED,
        finishedOn: '2026-03-10',
        reading: {
          readingId: first2026.id,
          number: 1,
          progress: { kind: 'page', value: 220 },
          totalPages: 220,
          startedOn: '2026-03-01',
          statusChangedAt: '2026-03-10T10:00:00.000Z',
        },
      },
    ]);

    const yearPage2 = await booksQuery.execute({
      accountId: account,
      year: 2026,
      page: 2,
      pageSize: 2,
    });
    expect(yearPage2.isOk).toBe(true);
    expect(yearPage2.instance.items).toEqual([
      {
        bookId: currentlyRereadingBook.id,
        workId: currentlyRereadingBook.workId,
        displayedShelf: DisplayedShelf.READING,
        openReadingId: activeReread.id,
        finishedOn: '2026-01',
        reading: {
          readingId: jan2026.id,
          number: 1,
          progress: undefined,
          totalPages: undefined,
          startedOn: undefined,
          statusChangedAt: '2026-01-31T10:00:00.000Z',
        },
      },
    ]);

    // Invalid year returns Result failure without throwing
    const badYear = await booksQuery.execute({
      accountId: account,
      year: 0,
      page: 1,
      pageSize: 24,
    });
    expect(badYear.isFailure).toBe(true);
    expect(badYear.errors).toEqual([PartialDateErrors.INVALID_PARTIAL_DATE]);
  });

  test('year view populates openReadingId for books finished in 2026 with an active or paused reread and omits it otherwise', async () => {
    const account = randomUUID();

    const finishedBeforeReading = makeReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2026-02-01',
      finishedOn: '2026-02-14',
      statusChangedAt: new Date('2026-02-14T10:00:00.000Z'),
    });
    const activeReading = makeReading({
      status: ReadingStatus.READING,
      startedOn: '2026-11-20',
    });
    const readingBook = await persist(
      makeBook({
        accountId: account,
        readings: [finishedBeforeReading, activeReading],
      }),
    );

    const finishedBeforePaused = makeReading({
      status: ReadingStatus.FINISHED,
      finishedOn: '2026-04-05',
      statusChangedAt: new Date('2026-04-05T10:00:00.000Z'),
    });
    const pausedReading = makeReading({
      status: ReadingStatus.PAUSED,
      startedOn: '2026-10-01',
    });
    const pausedBook = await persist(
      makeBook({
        accountId: account,
        readings: [finishedBeforePaused, pausedReading],
      }),
    );

    const finishedOnly = makeReading({
      status: ReadingStatus.FINISHED,
      finishedOn: '2026-06-10',
      statusChangedAt: new Date('2026-06-10T10:00:00.000Z'),
    });
    const finishedBook = await persist(
      makeBook({
        accountId: account,
        readings: [finishedOnly],
      }),
    );

    const res = await booksQuery.execute({
      accountId: account,
      year: 2026,
      page: 1,
      pageSize: LIBRARY_BOOKS_PAGE_SIZE,
    });
    expect(res.isOk).toBe(true);
    expect(res.instance.items).toEqual([
      expect.objectContaining({
        bookId: finishedBook.id,
        displayedShelf: DisplayedShelf.FINISHED,
        reading: expect.objectContaining({ readingId: finishedOnly.id }),
      }),
      expect.objectContaining({
        bookId: pausedBook.id,
        displayedShelf: DisplayedShelf.PAUSED,
        openReadingId: pausedReading.id,
        reading: expect.objectContaining({
          readingId: finishedBeforePaused.id,
        }),
      }),
      expect.objectContaining({
        bookId: readingBook.id,
        displayedShelf: DisplayedShelf.READING,
        openReadingId: activeReading.id,
        reading: expect.objectContaining({
          readingId: finishedBeforeReading.id,
        }),
      }),
    ]);
    expect(res.instance.items[0]).not.toHaveProperty('openReadingId');
  });

  test('book page query loads owned item with ordered readings and returns null for missing or other account', async () => {
    const account = randomUUID();
    const otherAccount = randomUUID();

    const undated = makeReading({
      status: ReadingStatus.FINISHED,
      notes: 'Undated first reading',
    });
    const past = makeReading({
      status: ReadingStatus.FINISHED,
      startedOn: '2024-01-05',
      finishedOn: '2024-01-20',
      rating: 5,
      ratingVisibility: Visibility.PUBLIC,
    });
    const current = makeReading({
      status: ReadingStatus.READING,
      startedOn: '2026-11-01',
      totalPages: 320,
      progress: { kind: 'page', value: 110 },
      notes: 'Current notes',
    });
    const book = await persist(
      makeBook({
        accountId: account,
        preferredEditionId: randomUUID(),
        readings: [current, past, undated],
      }),
    );

    const otherBook = await persist(
      makeBook({
        accountId: otherAccount,
        shelf: Shelf.TO_READ,
        readings: [],
      }),
    );

    const ownedResult = await bookPage.execute(account, book.id);
    expect(ownedResult.isOk).toBe(true);
    expect(ownedResult.instance).not.toBeNull();
    expect(ownedResult.instance!.quotes).toEqual([]);
    expect(ownedResult.instance!.item.id).toBe(book.id);
    expect(ownedResult.instance!.item.preferredEditionId).toBe(
      book.preferredEditionId,
    );
    expect(ownedResult.instance!.item.orderedReadings.map((r) => r.id)).toEqual(
      book.orderedReadings.map((r) => r.id),
    );

    const otherOwnerResult = await bookPage.execute(account, otherBook.id);
    expect(otherOwnerResult.isOk).toBe(true);
    expect(otherOwnerResult.instance).toBeNull();

    const missingResult = await bookPage.execute(account, randomUUID());
    expect(missingResult.isOk).toBe(true);
    expect(missingResult.instance).toBeNull();
  });

  test('book page query loads non-deleted quotes newest first (tie-breaking by id desc) and hides deleted quotes', async () => {
    const account = randomUUID();
    const reading = makeReading({
      status: ReadingStatus.READING,
      startedOn: '2026-11-01',
    });
    const book = await persist(
      makeBook({
        accountId: account,
        readings: [reading],
      }),
    );

    const olderTime = new Date('2026-11-01T10:00:00.000Z');
    const tieTime = new Date('2026-11-05T10:00:00.000Z');
    const deletedTime = new Date('2026-11-06T10:00:00.000Z');
    const lowId = '00000000-0000-4000-8000-000000000010';
    const highId = '00000000-0000-4000-8000-000000000020';
    const olderId = '00000000-0000-4000-8000-000000000030';
    const deletedId = '00000000-0000-4000-8000-000000000040';

    await prisma.client.quote.createMany({
      data: [
        {
          id: olderId,
          accountId: account,
          libraryItemId: book.id,
          readingId: reading.id,
          text: 'Older quote',
          page: 10,
          visibility: Visibility.PRIVATE,
          createdAt: olderTime,
          updatedAt: olderTime,
        },
        {
          id: lowId,
          accountId: account,
          libraryItemId: book.id,
          readingId: null,
          text: 'Tie lower id',
          page: 20,
          visibility: Visibility.PUBLIC,
          createdAt: tieTime,
          updatedAt: tieTime,
        },
        {
          id: highId,
          accountId: account,
          libraryItemId: book.id,
          readingId: reading.id,
          text: 'Tie higher id',
          page: 30,
          visibility: Visibility.PUBLIC,
          createdAt: tieTime,
          updatedAt: tieTime,
        },
        {
          id: deletedId,
          accountId: account,
          libraryItemId: book.id,
          readingId: reading.id,
          text: 'Soft deleted quote',
          page: 40,
          visibility: Visibility.PRIVATE,
          deletedAt: deletedTime,
          createdAt: deletedTime,
          updatedAt: deletedTime,
        },
      ],
    });

    const res = await bookPage.execute(account, book.id);
    expect(res.isOk).toBe(true);
    expect(res.instance!.quotes).toEqual([
      {
        quoteId: highId,
        readingId: reading.id,
        text: 'Tie higher id',
        page: 30,
        visibility: Visibility.PUBLIC,
        createdAt: tieTime,
      },
      {
        quoteId: lowId,
        text: 'Tie lower id',
        page: 20,
        visibility: Visibility.PUBLIC,
        createdAt: tieTime,
      },
      {
        quoteId: olderId,
        readingId: reading.id,
        text: 'Older quote',
        page: 10,
        visibility: Visibility.PRIVATE,
        createdAt: olderTime,
      },
    ]);
  });
});
