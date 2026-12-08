import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import {
  DisplayedShelf,
  LibraryItem,
  RECENT_FINISHED_SIZE,
  Reading,
  ReadingStatus,
  Shelf,
  TO_READ_SAMPLE_SIZE,
  Visibility,
} from '@literaclubs/library';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { LibraryItemPrisma } from '../../library-item.prisma';
import {
  FinishedReadingsCountPrisma,
  LibraryShelvesPrisma,
  OwnedWorksPrisma,
} from '../../library-read.prisma';

// Needs Postgres with the migrations applied. Every record gets random UUIDs and the suite deletes only the ids it created.
describe('Library read queries (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repo: LibraryItemPrisma;
  let shelves: LibraryShelvesPrisma;
  let owned: OwnedWorksPrisma;
  let count: FinishedReadingsCountPrisma;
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
        OwnedWorksPrisma,
        FinishedReadingsCountPrisma,
      ],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repo = moduleRef.get(LibraryItemPrisma);
    shelves = moduleRef.get(LibraryShelvesPrisma);
    owned = moduleRef.get(OwnedWorksPrisma);
    count = moduleRef.get(FinishedReadingsCountPrisma);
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
});
