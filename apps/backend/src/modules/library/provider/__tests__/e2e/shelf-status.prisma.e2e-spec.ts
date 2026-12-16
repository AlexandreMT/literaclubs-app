import 'dotenv/config';
import { Test, TestingModule } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import {
  DisplayedShelf,
  LibraryItem,
  Reading,
  ReadingStatus,
  Shelf,
  Visibility,
} from '@literaclubs/library';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';
import { LibraryItemPrisma } from '../../library-item.prisma';
import { ShelfStatusPrisma } from '../../library-read.prisma';

// Needs Postgres with the migrations applied. Every record gets random UUIDs and the suite deletes only the ids it created.
describe('ShelfStatusPrisma (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  let repo: LibraryItemPrisma;
  let query: ShelfStatusPrisma;
  const itemIds: string[] = [];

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

  const persist = async (
    accountId: string,
    workId: string,
    readings: Reading[],
    shelf?: Shelf,
  ): Promise<LibraryItem> => {
    const now = new Date('2026-04-01T12:00:00.000Z');
    const item = LibraryItem.create({
      id: randomUUID(),
      accountId,
      workId,
      shelf,
      readings,
      createdAt: now,
      updatedAt: now,
    });
    itemIds.push(item.id);
    const created = await repo.create(item);
    expect(created.errors).toBeFalsy();
    return item;
  };

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
      providers: [LibraryItemPrisma, ShelfStatusPrisma],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
    repo = moduleRef.get(LibraryItemPrisma);
    query = moduleRef.get(ShelfStatusPrisma);
  });

  afterAll(async () => {
    await prisma.client.libraryItem.deleteMany({
      where: { id: { in: itemIds } },
    });
    await moduleRef.close();
  });

  test('a work never added answers null', async () => {
    const result = await query.execute(randomUUID(), randomUUID());

    expect(result.isOk).toBe(true);
    expect(result.instance).toBeNull();
  });

  test('a book on Quero ler without a reading has reading null', async () => {
    const account = randomUUID();
    const work = randomUUID();
    const item = await persist(account, work, [], Shelf.TO_READ);

    const result = await query.execute(account, work);

    expect(result.instance).toEqual({
      bookId: item.id,
      displayedShelf: DisplayedShelf.TO_READ,
      reading: null,
    });
  });

  test('with two readings the most recently updated one wins, with page progress converted by its total pages', async () => {
    const account = randomUUID();
    const work = randomUUID();
    const item = await persist(account, work, [
      makeReading({
        status: ReadingStatus.FINISHED,
        startedOn: '2026-01-01',
        finishedOn: '2026-01-20',
        progress: { kind: 'page', value: 100 },
        totalPages: 100,
        updatedAt: new Date('2026-01-20T10:00:00.000Z'),
      }),
      makeReading({
        status: ReadingStatus.READING,
        startedOn: '2026-03-01',
        progress: { kind: 'page', value: 84 },
        totalPages: 250,
        updatedAt: new Date('2026-03-05T10:00:00.000Z'),
      }),
    ]);

    const result = await query.execute(account, work);

    expect(result.instance).toEqual({
      bookId: item.id,
      displayedShelf: DisplayedShelf.READING,
      reading: {
        status: ReadingStatus.READING,
        progressPercent: 34,
        updatedAt: '2026-03-05T10:00:00.000Z',
      },
    });
  });

  test('progress percent is kept for percent progress and null without progress', async () => {
    const accountB = randomUUID();
    const workB = randomUUID();
    await persist(accountB, workB, [
      makeReading({
        status: ReadingStatus.READING,
        startedOn: '2026-03-01',
        progress: { kind: 'percent', value: 40 },
      }),
    ]);
    const accountC = randomUUID();
    const workC = randomUUID();
    await persist(accountC, workC, [
      makeReading({ status: ReadingStatus.READING, startedOn: '2026-03-01' }),
    ]);

    const percent = await query.execute(accountB, workB);
    const noProgress = await query.execute(accountC, workC);

    expect(percent.instance?.reading?.progressPercent).toBe(40);
    expect(noProgress.instance?.reading?.progressPercent).toBeNull();
  });

  test('another person’s book is never returned', async () => {
    const owner = randomUUID();
    const work = randomUUID();
    await persist(owner, work, [], Shelf.WISHLIST);

    const result = await query.execute(randomUUID(), work);

    expect(result.isOk).toBe(true);
    expect(result.instance).toBeNull();
  });
});
