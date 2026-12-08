import 'dotenv/config';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Test, TestingModule } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import { ReadingProgressSource, ReadingStatus } from '@literaclubs/library';
import { DbModule } from '../../../../../db/db.module';
import { PrismaService } from '../../../../../db/prisma.service';

function loadBaselineBackfillSql(): string {
  const migrationsDir = join(__dirname, '../../../../../../prisma/migrations');
  const dir = readdirSync(migrationsDir).find((name) =>
    name.endsWith('_reading_progress_history'),
  );
  if (dir === undefined) {
    throw new Error('reading_progress_history migration directory not found');
  }
  const sql = readFileSync(join(migrationsDir, dir, 'migration.sql'), 'utf-8');
  const start = sql.indexOf('INSERT INTO "reading_progress_entry"');
  if (start === -1) {
    throw new Error('baseline INSERT statement not found in migration.sql');
  }
  return sql.slice(start);
}

describe('reading_progress_history baseline migration (e2e)', () => {
  let moduleRef: TestingModule;
  let prisma: PrismaService;
  const itemIds: string[] = [];

  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [DbModule],
    }).compile();
    await moduleRef.init();
    prisma = moduleRef.get(PrismaService);
  });

  afterAll(async () => {
    await prisma.client.libraryItem.deleteMany({
      where: { id: { in: itemIds } },
    });
    await moduleRef.close();
  });

  test('backfills baseline only for open readings with progress, computes local_date in America/Sao_Paulo, and is idempotent', async () => {
    const accountId = randomUUID();
    const readingWithPageId = randomUUID();
    const pausedWithPercentId = randomUUID();
    const openWithoutProgressId = randomUUID();
    const finishedWithProgressId = randomUUID();
    const abandonedWithProgressId = randomUUID();

    const lateNightUtc = new Date('2026-12-08T01:30:00.000Z'); // 2026-12-07 22:30 in America/Sao_Paulo
    const midnightSpUtc = new Date('2026-12-08T03:00:00.000Z'); // 2026-12-08 00:00 in America/Sao_Paulo

    const createItemWithReading = async (
      reading: Prisma.ReadingCreateWithoutLibraryItemInput,
    ) => {
      const itemId = randomUUID();
      itemIds.push(itemId);
      await prisma.client.libraryItem.create({
        data: {
          id: itemId,
          accountId,
          workId: randomUUID(),
          readings: { create: reading },
        },
      });
    };

    await createItemWithReading({
      id: readingWithPageId,
      status: ReadingStatus.READING,
      startedOn: new Date('2026-11-01T00:00:00.000Z'),
      startedOnPrecision: 'day',
      totalPages: 320,
      progressKind: 'page',
      progressValue: 145,
      statusChangedAt: lateNightUtc,
    });
    await createItemWithReading({
      id: pausedWithPercentId,
      status: ReadingStatus.PAUSED,
      startedOn: new Date('2026-11-01T00:00:00.000Z'),
      startedOnPrecision: 'day',
      totalPages: null,
      progressKind: 'percent',
      progressValue: 40,
      statusChangedAt: midnightSpUtc,
    });
    await createItemWithReading({
      id: openWithoutProgressId,
      status: ReadingStatus.READING,
      startedOn: new Date('2026-12-01T00:00:00.000Z'),
      startedOnPrecision: 'day',
      totalPages: 250,
      progressKind: null,
      progressValue: null,
      statusChangedAt: lateNightUtc,
    });
    await createItemWithReading({
      id: finishedWithProgressId,
      status: ReadingStatus.FINISHED,
      startedOn: new Date('2026-10-01T00:00:00.000Z'),
      startedOnPrecision: 'day',
      finishedOn: new Date('2026-10-20T00:00:00.000Z'),
      finishedOnPrecision: 'day',
      totalPages: 200,
      progressKind: 'page',
      progressValue: 200,
      statusChangedAt: lateNightUtc,
    });
    await createItemWithReading({
      id: abandonedWithProgressId,
      status: ReadingStatus.ABANDONED,
      startedOn: new Date('2026-10-01T00:00:00.000Z'),
      startedOnPrecision: 'day',
      totalPages: 200,
      progressKind: 'page',
      progressValue: 35,
      statusChangedAt: lateNightUtc,
    });

    const backfillSql = loadBaselineBackfillSql();
    await prisma.client.$executeRawUnsafe(backfillSql);
    // Re-run to verify idempotency
    await prisma.client.$executeRawUnsafe(backfillSql);

    const entries = await prisma.client.readingProgressEntry.findMany({
      where: {
        readingId: {
          in: [
            readingWithPageId,
            pausedWithPercentId,
            openWithoutProgressId,
            finishedWithProgressId,
            abandonedWithProgressId,
          ],
        },
      },
    });

    expect(entries).toHaveLength(2);

    const pageEntry = entries.find((e) => e.readingId === readingWithPageId);
    expect(pageEntry).toMatchObject({
      readingId: readingWithPageId,
      accountId,
      progressKind: 'page',
      progressValue: 145,
      totalPages: 320,
      source: ReadingProgressSource.BASELINE,
      recordedAt: lateNightUtc,
    });
    expect(pageEntry?.localDate.toISOString().slice(0, 10)).toBe('2026-12-07');

    const percentEntry = entries.find(
      (e) => e.readingId === pausedWithPercentId,
    );
    expect(percentEntry).toMatchObject({
      readingId: pausedWithPercentId,
      accountId,
      progressKind: 'percent',
      progressValue: 40,
      totalPages: null,
      source: ReadingProgressSource.BASELINE,
      recordedAt: midnightSpUtc,
    });
    expect(percentEntry?.localDate.toISOString().slice(0, 10)).toBe(
      '2026-12-08',
    );
  });
});
