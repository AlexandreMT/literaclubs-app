import { DisplayedShelf, ReadingStatus, Shelf } from '@literaclubs/library';
import { PrismaClient } from '@prisma/client';
import { loadCatalogSeedRows } from '../../catalog.seed';
import { loadUserSeedRows } from '../../users.seed';
import {
  loadLibrarySeedRows,
  seedLibrary,
  toLibrarySeeds,
} from '../../library.seed';

describe('library seed', () => {
  const rows = loadLibrarySeedRows();
  const users = loadUserSeedRows();
  const catalog = loadCatalogSeedRows();

  test('every row of library.json passes LibraryItem.tryCreate for the development account and catalog works', () => {
    const items = toLibrarySeeds(rows);
    const devAccountId = users[0]!.id;
    const catalogWorkIds = new Set(catalog.map((entry) => entry.workId));
    const catalogEditionIds = new Set(catalog.map((entry) => entry.editionId));

    expect(items).toHaveLength(3);
    for (const item of items) {
      expect(item.accountId).toBe(devAccountId);
      expect(catalogWorkIds.has(item.workId)).toBe(true);
      if (item.preferredEditionId !== undefined) {
        expect(catalogEditionIds.has(item.preferredEditionId)).toBe(true);
      }
    }

    const readingBook = items.find(
      (item) => item.displayedShelf === DisplayedShelf.READING,
    );
    const toReadBook = items.find(
      (item) => item.displayedShelf === DisplayedShelf.TO_READ,
    );
    const finishedTwiceBook = items.find(
      (item) => item.displayedShelf === DisplayedShelf.FINISHED,
    );

    expect(readingBook).toBeDefined();
    expect(readingBook?.openReading?.status).toBe(ReadingStatus.READING);

    expect(toReadBook).toBeDefined();
    expect(toReadBook?.shelf).toBe(Shelf.TO_READ);
    expect(toReadBook?.readings).toEqual([]);

    expect(finishedTwiceBook).toBeDefined();
    expect(finishedTwiceBook?.readings).toHaveLength(2);
    expect(finishedTwiceBook?.rereadCount).toBe(1);
    expect(
      finishedTwiceBook?.readings.every(
        (reading) => reading.status === ReadingStatus.FINISHED,
      ),
    ).toBe(true);
  });

  test('refused rows make toLibrarySeeds throw listing every refused row', () => {
    const [valid] = rows;

    expect(() =>
      toLibrarySeeds([
        { ...valid!, id: 'not-a-uuid' },
        { ...valid!, shelf: undefined, readings: [] },
      ]),
    ).toThrow(/Invalid library seed rows[\s\S]*not-a-uuid[\s\S]*BOOK_EMPTY/);
  });

  test('seedLibrary upserts items and readings idempotently inside a transaction', async () => {
    const tx = {
      libraryItem: { upsert: jest.fn().mockResolvedValue({}) },
      reading: {
        upsert: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
    };
    const transaction = jest.fn(
      (callback: (client: typeof tx) => Promise<void>) => callback(tx),
    );
    const prisma = {
      $transaction: transaction,
    } as unknown as PrismaClient;

    await seedLibrary(prisma);
    await seedLibrary(prisma);

    expect(transaction).toHaveBeenCalledTimes(6);
    expect(tx.libraryItem.upsert).toHaveBeenCalledTimes(6);
    expect(tx.reading.upsert).toHaveBeenCalledTimes(6);
    expect(tx.reading.deleteMany).toHaveBeenCalledTimes(6);
  });
});
