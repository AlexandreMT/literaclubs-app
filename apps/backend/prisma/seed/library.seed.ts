import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  LibraryItem,
  type ProgressValue,
  type Reading,
  type ReadingProps,
  type ReadingStatus,
  type Shelf,
  type Visibility,
} from '@literaclubs/library';
import { PartialDate } from '@literaclubs/shared';
import { PrismaClient } from '@prisma/client';

export type LibrarySeedReadingRow = {
  id: string;
  status: string;
  editionId?: string;
  totalPages?: number;
  startedOn?: string;
  finishedOn?: string;
  progress?: ProgressValue;
  rating?: number;
  ratingVisibility: string;
  notes?: string;
  statusChangedAt?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type LibrarySeedRow = {
  id: string;
  accountId: string;
  workId: string;
  shelf?: string;
  preferredEditionId?: string;
  createdAt?: string;
  updatedAt?: string;
  readings: LibrarySeedReadingRow[];
};

const DEFAULT_SEED_TIME = new Date('2026-11-15T12:00:00.000Z');

function requiredSeedId(raw: string | undefined): string {
  return typeof raw === 'string' && raw.trim() !== '' ? raw : 'empty';
}

function parseSeedDate(raw: string | undefined, fallback: Date): Date {
  return raw !== undefined ? new Date(raw) : fallback;
}

function readingDateToStorage(value?: string): {
  date: Date | null;
  precision: string | null;
} {
  if (value === undefined) {
    return { date: null, precision: null };
  }
  const parsed = PartialDate.create(value);
  return {
    date: new Date(`${parsed.firstDay}T00:00:00.000Z`),
    precision: parsed.precision,
  };
}

function readingColumnsOf(reading: Reading) {
  const started = readingDateToStorage(reading.startedOn);
  const finished = readingDateToStorage(reading.finishedOn);
  return {
    status: reading.status,
    editionId: reading.editionId ?? null,
    totalPages: reading.totalPages ?? null,
    startedOn: started.date,
    startedOnPrecision: started.precision,
    finishedOn: finished.date,
    finishedOnPrecision: finished.precision,
    progressKind: reading.progress?.kind ?? null,
    progressValue: reading.progress?.value ?? null,
    rating: reading.rating ?? null,
    ratingVisibility: reading.ratingVisibility,
    notes: reading.notes ?? null,
    clubId: reading.clubId ?? null,
    clubReadingId: reading.clubReadingId ?? null,
    statusChangedAt: reading.statusChangedAt,
    updatedAt: reading.updatedAt,
  };
}

export function loadLibrarySeedRows(): LibrarySeedRow[] {
  const content = readFileSync(join(__dirname, 'data/library.json'), 'utf-8');
  return JSON.parse(content) as LibrarySeedRow[];
}

/** Validates every library item and its readings through `LibraryItem.tryCreate`, stopping with all refused rows. */
export function toLibrarySeeds(rows: LibrarySeedRow[]): LibraryItem[] {
  const items: LibraryItem[] = [];
  const refused: string[] = [];

  for (const row of rows) {
    const itemCreatedAt = parseSeedDate(row.createdAt, DEFAULT_SEED_TIME);
    const itemUpdatedAt = parseSeedDate(row.updatedAt, itemCreatedAt);
    const rawReadings = Array.isArray(row.readings) ? row.readings : [];

    const readingProps: ReadingProps[] = rawReadings.map((reading) => {
      const createdAt = parseSeedDate(reading.createdAt, itemCreatedAt);
      const updatedAt = parseSeedDate(reading.updatedAt, createdAt);
      const statusChangedAt = parseSeedDate(reading.statusChangedAt, updatedAt);
      return {
        id: requiredSeedId(reading.id),
        status: reading.status as ReadingStatus,
        editionId: reading.editionId,
        totalPages: reading.totalPages,
        startedOn: reading.startedOn,
        finishedOn: reading.finishedOn,
        progress: reading.progress,
        rating: reading.rating,
        ratingVisibility: reading.ratingVisibility as Visibility,
        notes: reading.notes,
        statusChangedAt,
        createdAt,
        updatedAt,
      };
    });

    const item = LibraryItem.tryCreate({
      id: requiredSeedId(row.id),
      accountId: row.accountId,
      workId: row.workId,
      shelf: row.shelf as Shelf | undefined,
      preferredEditionId: row.preferredEditionId,
      readings: readingProps as unknown as Reading[],
      createdAt: itemCreatedAt,
      updatedAt: itemUpdatedAt,
    });

    if (item.isFailure) {
      refused.push(`${row.id || 'missing-id'}: ${item.errors.join(', ')}`);
    } else {
      items.push(item.instance);
    }
  }

  if (refused.length > 0) {
    throw new Error(`Invalid library seed rows:\n${refused.join('\n')}`);
  }
  return items;
}

/** Upserts the development account's library items and readings idempotently. */
export async function seedLibrary(prisma: PrismaClient): Promise<void> {
  const items = toLibrarySeeds(loadLibrarySeedRows());

  for (const item of items) {
    const readings = [
      ...item.readings.filter((reading) => !reading.isOpen),
      ...item.readings.filter((reading) => reading.isOpen),
    ];
    const keepIds = item.readings.map((reading) => reading.id);

    await prisma.$transaction(async (tx) => {
      await tx.libraryItem.upsert({
        where: { id: item.id },
        create: {
          id: item.id,
          accountId: item.accountId,
          workId: item.workId,
          shelf: item.shelf ?? null,
          preferredEditionId: item.preferredEditionId ?? null,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
        },
        update: {
          accountId: item.accountId,
          workId: item.workId,
          shelf: item.shelf ?? null,
          preferredEditionId: item.preferredEditionId ?? null,
        },
      });

      for (const reading of readings) {
        const columns = readingColumnsOf(reading);
        await tx.reading.upsert({
          where: { id: reading.id },
          create: {
            id: reading.id,
            libraryItemId: item.id,
            createdAt: reading.createdAt,
            ...columns,
          },
          update: columns,
        });
      }

      await tx.reading.deleteMany({
        where: {
          libraryItemId: item.id,
          ...(keepIds.length > 0 ? { id: { notIn: keepIds } } : {}),
        },
      });
    });
  }
}
