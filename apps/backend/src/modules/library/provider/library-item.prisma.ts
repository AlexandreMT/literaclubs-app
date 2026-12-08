import { Injectable } from '@nestjs/common';
import {
  LibraryErrors,
  LibraryItem,
  LibraryItemRepository,
  ProgressValue,
  Reading,
  ReadingStatus,
  Shelf,
  Visibility,
} from '@literaclubs/library';
import {
  DateOnly,
  PartialDate,
  PartialDateErrors,
  PartialDatePrecision,
  Result,
} from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

type Client = Prisma.TransactionClient;

const UNIQUE_VIOLATION = 'P2002';
const BOOK_UNIQUE_CONSTRAINT = 'library_item_account_id_work_id_key';
const OPEN_READING_UNIQUE_INDEX = 'reading_one_open_per_item';
const ISO_DATE_LENGTH = 10;

const withReadings = {
  readings: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.LibraryItemInclude;

type LibraryItemRow = Prisma.LibraryItemGetPayload<{
  include: typeof withReadings;
}>;
type ReadingRow = LibraryItemRow['readings'][number];
type ReadingColumns = Omit<
  Prisma.ReadingUncheckedCreateInput,
  'id' | 'libraryItemId' | 'createdAt'
>;

interface PreparedReading {
  reading: Reading;
  columns: ReadingColumns;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isPrismaTransactionContext(
  tx: unknown,
): tx is PrismaTransactionContext {
  return isRecord(tx) && isRecord(tx.client);
}

function readingDateFromStorage(
  date: Date | null,
  precision: string | null,
): Result<string | undefined> {
  if (date === null && precision === null) {
    return Result.ok(undefined);
  }
  if (date === null || precision === null) {
    return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
  }

  const parsed = PartialDate.fromStorage(
    date.toISOString().slice(0, ISO_DATE_LENGTH),
    precision as PartialDatePrecision,
  );
  return parsed.isFailure
    ? Result.fail(parsed.errors)
    : Result.ok(parsed.instance.value);
}

function readingDateToStorage(
  value?: string,
): Result<{ date: Date | null; precision: string | null }> {
  if (value === undefined) {
    return Result.ok({ date: null, precision: null });
  }
  const parsed = PartialDate.tryCreate(value);
  if (parsed.isFailure) {
    return Result.fail(parsed.errors);
  }
  return Result.ok({
    date: new Date(`${parsed.instance.firstDay}T00:00:00.000Z`),
    precision: parsed.instance.precision,
  });
}

function readingToDomain(row: ReadingRow): Result<Reading> {
  const startedOn = readingDateFromStorage(
    row.startedOn,
    row.startedOnPrecision,
  );
  const finishedOn = readingDateFromStorage(
    row.finishedOn,
    row.finishedOnPrecision,
  );
  const dates = Result.combine([startedOn, finishedOn]);
  if (dates.isFailure) {
    return Result.fail(dates.errors);
  }

  const progress: ProgressValue | undefined =
    row.progressKind === null && row.progressValue === null
      ? undefined
      : {
          kind: row.progressKind as ProgressValue['kind'],
          value: row.progressValue as number,
        };

  return Reading.tryCreate({
    id: row.id,
    status: row.status as ReadingStatus,
    editionId: row.editionId ?? undefined,
    totalPages: row.totalPages ?? undefined,
    startedOn: dates.instance[0],
    finishedOn: dates.instance[1],
    progress,
    rating: row.rating ?? undefined,
    ratingVisibility: row.ratingVisibility as Visibility,
    notes: row.notes ?? undefined,
    clubId: row.clubId ?? undefined,
    clubReadingId: row.clubReadingId ?? undefined,
    statusChangedAt: row.statusChangedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

function toDomain(row: LibraryItemRow): Result<LibraryItem> {
  const readings = Result.combine(row.readings.map(readingToDomain));
  if (readings.isFailure) {
    return Result.fail(readings.errors);
  }

  return LibraryItem.tryCreate({
    id: row.id,
    accountId: row.accountId,
    workId: row.workId,
    shelf: (row.shelf as Shelf | null) ?? undefined,
    preferredEditionId: row.preferredEditionId ?? undefined,
    readings: [...readings.instance],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

function readingColumnsOf(reading: Reading): Result<ReadingColumns> {
  const started = readingDateToStorage(reading.startedOn);
  const finished = readingDateToStorage(reading.finishedOn);
  const dates = Result.combine([started, finished]);
  if (dates.isFailure) {
    return Result.fail(dates.errors);
  }

  const [startedStorage, finishedStorage] = dates.instance;
  return Result.ok({
    status: reading.status,
    editionId: reading.editionId ?? null,
    totalPages: reading.totalPages ?? null,
    startedOn: startedStorage.date,
    startedOnPrecision: startedStorage.precision,
    finishedOn: finishedStorage.date,
    finishedOnPrecision: finishedStorage.precision,
    progressKind: reading.progress?.kind ?? null,
    progressValue: reading.progress?.value ?? null,
    rating: reading.rating ?? null,
    ratingVisibility: reading.ratingVisibility,
    notes: reading.notes ?? null,
    clubId: reading.clubId ?? null,
    clubReadingId: reading.clubReadingId ?? null,
    statusChangedAt: reading.statusChangedAt,
    updatedAt: reading.updatedAt,
  });
}

function prepareReadings(
  readings: readonly Reading[],
): Result<PreparedReading[]> {
  const prepared: PreparedReading[] = [];
  for (const reading of readings) {
    const columns = readingColumnsOf(reading);
    if (columns.isFailure) {
      return Result.fail(columns.errors);
    }
    prepared.push({ reading, columns: columns.instance });
  }
  return Result.ok(prepared);
}

function closedFirst(entries: readonly PreparedReading[]): PreparedReading[] {
  return [
    ...entries.filter(({ reading }) => !reading.isOpen),
    ...entries.filter(({ reading }) => reading.isOpen),
  ];
}

function uniqueConstraintNameOf(error: Prisma.PrismaClientKnownRequestError): {
  index?: string;
  fields?: string[];
} {
  const meta = error.meta;
  if (!isRecord(meta)) {
    return {};
  }

  const driverError = meta.driverAdapterError;
  if (isRecord(driverError) && isRecord(driverError.cause)) {
    const constraint = driverError.cause.constraint;
    if (isRecord(constraint)) {
      if (typeof constraint.index === 'string') {
        return { index: constraint.index };
      }
      if (
        Array.isArray(constraint.fields) &&
        constraint.fields.every((field) => typeof field === 'string')
      ) {
        return { fields: constraint.fields };
      }
    }
  }

  if (typeof meta.target === 'string') {
    return { index: meta.target };
  }
  if (
    Array.isArray(meta.target) &&
    meta.target.every((item) => typeof item === 'string')
  ) {
    return { fields: meta.target };
  }

  return {};
}

function sameFields(
  actual: readonly string[] | undefined,
  expected: readonly string[],
): boolean {
  return (
    actual !== undefined &&
    actual.length === expected.length &&
    expected.every((field, index) => actual[index] === field)
  );
}

function mapUniqueViolation(error: unknown): string | null {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== UNIQUE_VIOLATION
  ) {
    return null;
  }

  const { index, fields } = uniqueConstraintNameOf(error);
  if (
    index === BOOK_UNIQUE_CONSTRAINT ||
    sameFields(fields, ['account_id', 'work_id']) ||
    sameFields(fields, ['accountId', 'workId'])
  ) {
    return LibraryErrors.BOOK_ALREADY_IN_LIBRARY;
  }

  if (index === OPEN_READING_UNIQUE_INDEX) {
    return LibraryErrors.OPEN_READING_EXISTS;
  }

  if (index === undefined && fields === undefined) {
    if (error.message.includes(`\`${BOOK_UNIQUE_CONSTRAINT}\``)) {
      return LibraryErrors.BOOK_ALREADY_IN_LIBRARY;
    }
    if (error.message.includes(`\`${OPEN_READING_UNIQUE_INDEX}\``)) {
      return LibraryErrors.OPEN_READING_EXISTS;
    }
  }

  return null;
}

/** Prisma repository for the `LibraryItem` aggregate and its `Reading` entities. */
@Injectable()
export class LibraryItemPrisma implements LibraryItemRepository {
  constructor(private readonly prisma: PrismaService) {}

  private clientOf(tx?: unknown): Client {
    return isPrismaTransactionContext(tx) ? tx.client : this.prisma.client;
  }

  private async runMappedWrite(
    write: () => Promise<void>,
  ): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      try {
        await write();
        return Result.ok();
      } catch (error: unknown) {
        const code = mapUniqueViolation(error);
        if (code !== null) {
          return Result.fail(code);
        }
        throw error;
      }
    });
  }

  private findOne(
    where: Prisma.LibraryItemWhereInput,
    tx?: unknown,
  ): Promise<Result<LibraryItem | null>> {
    return Result.tryAsync(async () => {
      const query = (client: Client) =>
        client.libraryItem.findFirst({
          where,
          include: withReadings,
        });
      const row = isPrismaTransactionContext(tx)
        ? await query(tx.client)
        : await this.prisma.client.$transaction(query, {
            isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
          });
      return row ? toDomain(row) : Result.ok(null);
    });
  }

  async findById(
    id: string,
    tx?: unknown,
  ): Promise<Result<LibraryItem | null>> {
    return this.findOne({ id }, tx);
  }

  async findByReadingId(
    readingId: string,
  ): Promise<Result<LibraryItem | null>> {
    return this.findOne({ readings: { some: { id: readingId } } });
  }

  async findByAccountAndWork(
    accountId: string,
    workId: string,
  ): Promise<Result<LibraryItem | null>> {
    return this.findOne({ accountId, workId });
  }

  async create(item: LibraryItem, tx?: unknown): Promise<Result<void>> {
    const prepared = prepareReadings(item.readings);
    if (prepared.isFailure) {
      return Result.fail(prepared.errors);
    }
    const ordered = closedFirst(prepared.instance);

    return this.runMappedWrite(async () => {
      await this.clientOf(tx).libraryItem.create({
        data: {
          id: item.id,
          accountId: item.accountId,
          workId: item.workId,
          shelf: item.shelf ?? null,
          preferredEditionId: item.preferredEditionId ?? null,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
          readings:
            ordered.length > 0
              ? {
                  create: ordered.map(({ reading, columns }) => ({
                    id: reading.id,
                    createdAt: reading.createdAt,
                    ...columns,
                  })),
                }
              : undefined,
        },
      });
    });
  }

  async save(item: LibraryItem, tx?: unknown): Promise<Result<void>> {
    const prepared = prepareReadings(item.readings);
    if (prepared.isFailure) {
      return Result.fail(prepared.errors);
    }
    const ordered = closedFirst(prepared.instance);
    const keepIds = item.readings.map((reading) => reading.id);

    const steps = async (client: Client): Promise<void> => {
      await client.libraryItem.update({
        where: { id: item.id },
        data: {
          shelf: item.shelf ?? null,
          preferredEditionId: item.preferredEditionId ?? null,
          updatedAt: item.updatedAt,
        },
      });

      // Upsert closed readings before open ones so an undo that closes one reading and opens
      // another never trips the partial index, and upsert before deleting removed readings so
      // a concurrent open reading is not deleted behind the aggregate's back.
      for (const { reading, columns } of ordered) {
        await client.reading.upsert({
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

      await client.reading.deleteMany({
        where: {
          libraryItemId: item.id,
          ...(keepIds.length > 0 ? { id: { notIn: keepIds } } : {}),
        },
      });

      if (item.pendingProgressEntries.length > 0) {
        await client.readingProgressEntry.createMany({
          data: item.pendingProgressEntries.map((entry) => ({
            id: entry.id,
            readingId: entry.readingId,
            accountId: entry.accountId,
            progressKind: entry.progress.kind,
            progressValue: entry.progress.value,
            totalPages: entry.totalPages ?? null,
            source: entry.source,
            recordedAt: entry.recordedAt,
            localDate: DateOnly.create(entry.localDate).asDate,
          })),
          skipDuplicates: true,
        });
      }
    };

    return this.runMappedWrite(() =>
      isPrismaTransactionContext(tx)
        ? steps(tx.client)
        : this.prisma.runInTransaction((context) => steps(context.client)),
    );
  }

  async delete(id: string, tx?: unknown): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      await this.clientOf(tx).libraryItem.deleteMany({ where: { id } });
    });
  }
}
