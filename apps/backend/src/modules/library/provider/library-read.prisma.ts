import { Injectable } from '@nestjs/common';
import {
  type BookPageData,
  type BookPageQuoteRow,
  type CountFinishedReadingsQuery,
  DisplayedShelf,
  type FindBookPageQuery,
  type FindLibraryBooksFilter,
  type FindLibraryBooksQuery,
  type FindLibraryShelvesQuery,
  type FindOwnedWorksQuery,
  type FindShelfStatusQuery,
  type LibraryBookCardReadingDTO,
  type LibraryBookCardRowDTO,
  type LibraryBooksRowsDTO,
  LibraryErrors,
  type LibraryShelvesRowsDTO,
  type OwnedWorkDTO,
  type ProgressValue,
  RECENT_FINISHED_SIZE,
  ReadingStatus,
  type ShelfStatusDTO,
  TO_READ_SAMPLE_SIZE,
  Visibility,
} from '@literaclubs/library';
import {
  PartialDate,
  PartialDateErrors,
  type PartialDatePrecision,
  Result,
} from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../db/prisma.service';
import { LibraryItemPrisma } from './library-item.prisma';

type RawQueryClient = Pick<PrismaService['client'], '$queryRaw'>;

const DISPLAYED_SHELVES: ReadonlySet<string> = new Set(
  Object.values(DisplayedShelf),
);

const DATE_PRECISIONS: ReadonlySet<string> = new Set(['year', 'month', 'day']);
const MIN_FILTER_YEAR = 1000;
const MAX_FILTER_YEAR = 9999;

interface ShelfCountRow {
  displayedShelf: string | null;
  count: number;
}

interface ReadingSummaryFields {
  readingId: string;
  readingNumber: number;
  progressKind: string | null;
  progressValue: number | null;
  totalPages: number | null;
  startedOn: string | null;
  startedOnPrecision: string | null;
  statusChangedAt: Date | string;
}

interface ReadingCardRow extends ReadingSummaryFields {
  bookId: string;
  workId: string;
  displayedShelf: string | null;
}

interface YearReadingCardRow extends ReadingCardRow {
  openReadingId: string | null;
  finishedOn: string | null;
  finishedOnPrecision: string | null;
}

interface BookListCardRow {
  bookId: string;
  workId: string;
  displayedShelf: string | null;
  readingId: string | null;
  readingNumber: number | null;
  progressKind: string | null;
  progressValue: number | null;
  totalPages: number | null;
  startedOn: string | null;
  startedOnPrecision: string | null;
  statusChangedAt: Date | string | null;
  finishedOn: string | null;
  finishedOnPrecision: string | null;
}

interface BaseCardRow {
  bookId: string;
  workId: string;
  displayedShelf: string | null;
}

interface FinishedCardRow {
  bookId: string;
  workId: string;
  displayedShelf: string | null;
  finishedOn: string | null;
  finishedOnPrecision: string | null;
}

interface OwnedWorkRow {
  bookId: string;
  workId: string;
  displayedShelf: string | null;
  hasFinishedReading: boolean;
}

function emptyCounts(): Record<DisplayedShelf, number> {
  return {
    [DisplayedShelf.READING]: 0,
    [DisplayedShelf.PAUSED]: 0,
    [DisplayedShelf.TO_READ]: 0,
    [DisplayedShelf.WISHLIST]: 0,
    [DisplayedShelf.FINISHED]: 0,
    [DisplayedShelf.ABANDONED]: 0,
  };
}

function itemsWhereSql(
  accountId: string,
  workIds?: readonly string[],
): Prisma.Sql {
  if (workIds === undefined) {
    return Prisma.sql`li.account_id = ${accountId}`;
  }
  return Prisma.sql`li.account_id = ${accountId} AND li.work_id IN (${Prisma.join(workIds)})`;
}

/**
 * Shared CTE computing each book's `displayed_shelf` and reading numbers with the exact same
 * ordering and precedence rules as `LibraryItem.displayedShelf` and `LibraryItem.orderedReadings`.
 */
function bookShelvesCte(
  accountId: string,
  workIds?: readonly string[],
): Prisma.Sql {
  return Prisma.sql`
    WITH target_items AS (
      SELECT id, work_id, shelf, updated_at
      FROM library_item li
      WHERE ${itemsWhereSql(accountId, workIds)}
    ),
    ranked_readings AS (
      SELECT
        r.id,
        r.library_item_id,
        r.status,
        r.total_pages,
        r.started_on,
        r.started_on_precision,
        r.finished_on,
        r.finished_on_precision,
        r.progress_kind,
        r.progress_value,
        r.status_changed_at,
        ROW_NUMBER() OVER (
          PARTITION BY r.library_item_id
          ORDER BY
            (r.started_on IS NULL AND r.finished_on IS NULL) DESC,
            COALESCE(r.started_on, r.finished_on) ASC NULLS FIRST,
            r.created_at ASC,
            r.id ASC
        )::int AS reading_number,
        ROW_NUMBER() OVER (
          PARTITION BY r.library_item_id
          ORDER BY
            (r.started_on IS NULL AND r.finished_on IS NULL) ASC,
            COALESCE(r.started_on, r.finished_on) DESC NULLS LAST,
            r.created_at DESC,
            r.id DESC
        )::int AS latest_rank
      FROM reading r
      JOIN target_items ti ON ti.id = r.library_item_id
    ),
    book_shelves AS (
      SELECT
        ti.id AS book_id,
        ti.work_id,
        ti.updated_at,
        CASE
          WHEN open_r.id IS NOT NULL THEN open_r.status
          WHEN ti.shelf IS NOT NULL THEN ti.shelf
          ELSE latest_r.status
        END AS displayed_shelf,
        open_r.id AS open_reading_id,
        open_r.reading_number AS open_reading_number,
        open_r.progress_kind AS open_progress_kind,
        open_r.progress_value AS open_progress_value,
        open_r.total_pages AS open_total_pages,
        open_r.started_on AS open_started_on,
        open_r.started_on_precision AS open_started_on_precision,
        open_r.status_changed_at AS open_status_changed_at,
        latest_r.finished_on AS latest_finished_on,
        latest_r.finished_on_precision AS latest_finished_on_precision,
        latest_r.status_changed_at AS latest_status_changed_at
      FROM target_items ti
      LEFT JOIN ranked_readings open_r
        ON open_r.library_item_id = ti.id
        AND open_r.status IN (${ReadingStatus.READING}, ${ReadingStatus.PAUSED})
      LEFT JOIN ranked_readings latest_r
        ON latest_r.library_item_id = ti.id
        AND latest_r.latest_rank = 1
    )
  `;
}

function parseDisplayedShelf(raw: string | null): Result<DisplayedShelf> {
  if (raw === null || !DISPLAYED_SHELVES.has(raw)) {
    return Result.fail(LibraryErrors.SHELF_INVALID);
  }
  return Result.ok(raw as DisplayedShelf);
}

function readingDateFromStorage(
  firstDay: string | null,
  precision: string | null,
): Result<string | null> {
  if (firstDay === null && precision === null) {
    return Result.ok(null);
  }
  if (
    firstDay === null ||
    precision === null ||
    !DATE_PRECISIONS.has(precision)
  ) {
    return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
  }

  const parsed = PartialDate.fromStorage(
    firstDay,
    precision as PartialDatePrecision,
  );
  return parsed.isFailure
    ? Result.fail(parsed.errors)
    : Result.ok(parsed.instance.value);
}

function progressFromStorage(
  kind: string | null,
  value: number | null,
): Result<ProgressValue | null> {
  if (kind === null && value === null) {
    return Result.ok(null);
  }
  if (kind === null || value === null) {
    return Result.fail(LibraryErrors.PROGRESS_INVALID);
  }
  if (kind !== 'page' && kind !== 'percent') {
    return Result.fail(LibraryErrors.PROGRESS_INVALID);
  }
  return Result.ok({ kind, value });
}

function formatInstant(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toCountsDTO(
  rows: readonly ShelfCountRow[],
): Result<Record<DisplayedShelf, number>> {
  const counts = emptyCounts();
  for (const row of rows) {
    const shelf = parseDisplayedShelf(row.displayedShelf);
    if (shelf.isFailure) {
      return Result.fail(shelf.errors);
    }
    counts[shelf.instance] = row.count;
  }
  return Result.ok(counts);
}

function toReadingSummary(
  fields: ReadingSummaryFields,
): Result<LibraryBookCardReadingDTO> {
  const progress = progressFromStorage(
    fields.progressKind,
    fields.progressValue,
  );
  const startedOn = readingDateFromStorage(
    fields.startedOn,
    fields.startedOnPrecision,
  );
  const combined = Result.combine([progress, startedOn]);
  if (combined.isFailure) {
    return Result.fail(combined.errors);
  }

  return Result.ok({
    readingId: fields.readingId,
    number: fields.readingNumber,
    progress: progress.instance ?? undefined,
    totalPages: fields.totalPages ?? undefined,
    startedOn: startedOn.instance ?? undefined,
    statusChangedAt: formatInstant(fields.statusChangedAt),
  });
}

function toReadingCardDTO(row: ReadingCardRow): Result<LibraryBookCardRowDTO> {
  const displayedShelf = parseDisplayedShelf(row.displayedShelf);
  const reading = toReadingSummary(row);
  const combined = Result.combine([displayedShelf, reading]);
  if (combined.isFailure) {
    return Result.fail(combined.errors);
  }

  return Result.ok({
    bookId: row.bookId,
    workId: row.workId,
    displayedShelf: displayedShelf.instance,
    openReadingId: reading.instance.readingId,
    reading: reading.instance,
  });
}

function toToReadCardDTO(row: BaseCardRow): Result<LibraryBookCardRowDTO> {
  const displayedShelf = parseDisplayedShelf(row.displayedShelf);
  if (displayedShelf.isFailure) {
    return Result.fail(displayedShelf.errors);
  }

  return Result.ok({
    bookId: row.bookId,
    workId: row.workId,
    displayedShelf: displayedShelf.instance,
  });
}

function toFinishedCardDTO(
  row: FinishedCardRow,
): Result<LibraryBookCardRowDTO> {
  const displayedShelf = parseDisplayedShelf(row.displayedShelf);
  const finishedOn = readingDateFromStorage(
    row.finishedOn,
    row.finishedOnPrecision,
  );
  const combined = Result.combine([displayedShelf, finishedOn]);
  if (combined.isFailure) {
    return Result.fail(combined.errors);
  }

  return Result.ok({
    bookId: row.bookId,
    workId: row.workId,
    displayedShelf: displayedShelf.instance,
    finishedOn: finishedOn.instance ?? undefined,
  });
}

function toBookListCardDTO(
  row: BookListCardRow,
): Result<LibraryBookCardRowDTO> {
  const displayedShelf = parseDisplayedShelf(row.displayedShelf);
  if (displayedShelf.isFailure) {
    return Result.fail(displayedShelf.errors);
  }

  if (
    displayedShelf.instance === DisplayedShelf.READING ||
    displayedShelf.instance === DisplayedShelf.PAUSED
  ) {
    if (
      row.readingId === null ||
      row.readingNumber === null ||
      row.statusChangedAt === null
    ) {
      return Result.fail(LibraryErrors.READING_NOT_FOUND);
    }
    const reading = toReadingSummary({
      readingId: row.readingId,
      readingNumber: row.readingNumber,
      progressKind: row.progressKind,
      progressValue: row.progressValue,
      totalPages: row.totalPages,
      startedOn: row.startedOn,
      startedOnPrecision: row.startedOnPrecision,
      statusChangedAt: row.statusChangedAt,
    });
    if (reading.isFailure) {
      return Result.fail(reading.errors);
    }
    return Result.ok({
      bookId: row.bookId,
      workId: row.workId,
      displayedShelf: displayedShelf.instance,
      openReadingId: reading.instance.readingId,
      reading: reading.instance,
    });
  }

  if (displayedShelf.instance === DisplayedShelf.FINISHED) {
    const finishedOn = readingDateFromStorage(
      row.finishedOn,
      row.finishedOnPrecision,
    );
    if (finishedOn.isFailure) {
      return Result.fail(finishedOn.errors);
    }
    return Result.ok({
      bookId: row.bookId,
      workId: row.workId,
      displayedShelf: displayedShelf.instance,
      finishedOn: finishedOn.instance ?? undefined,
    });
  }

  return Result.ok({
    bookId: row.bookId,
    workId: row.workId,
    displayedShelf: displayedShelf.instance,
  });
}

function toYearReadingCardDTO(
  row: YearReadingCardRow,
): Result<LibraryBookCardRowDTO> {
  const displayedShelf = parseDisplayedShelf(row.displayedShelf);
  const reading = toReadingSummary(row);
  const finishedOn = readingDateFromStorage(
    row.finishedOn,
    row.finishedOnPrecision,
  );
  const combined = Result.combine([displayedShelf, reading, finishedOn]);
  if (combined.isFailure) {
    return Result.fail(combined.errors);
  }
  if (finishedOn.instance === null) {
    return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
  }
  const isOpenShelf =
    displayedShelf.instance === DisplayedShelf.READING ||
    displayedShelf.instance === DisplayedShelf.PAUSED;
  if (isOpenShelf && row.openReadingId === null) {
    return Result.fail(LibraryErrors.READING_NOT_FOUND);
  }

  return Result.ok({
    bookId: row.bookId,
    workId: row.workId,
    displayedShelf: displayedShelf.instance,
    ...(isOpenShelf && row.openReadingId !== null
      ? { openReadingId: row.openReadingId }
      : {}),
    finishedOn: finishedOn.instance,
    reading: reading.instance,
  });
}

function toOwnedWorkDTO(row: OwnedWorkRow): Result<OwnedWorkDTO> {
  const displayedShelf = parseDisplayedShelf(row.displayedShelf);
  if (displayedShelf.isFailure) {
    return Result.fail(displayedShelf.errors);
  }

  return Result.ok({
    workId: row.workId,
    bookId: row.bookId,
    displayedShelf: displayedShelf.instance,
    hasFinishedReading: row.hasFinishedReading,
  });
}

function findShelfCounts(
  client: RawQueryClient,
  accountId: string,
): Promise<ShelfCountRow[]> {
  return client.$queryRaw<ShelfCountRow[]>(Prisma.sql`
    ${bookShelvesCte(accountId)}
    SELECT displayed_shelf AS "displayedShelf", COUNT(*)::int AS count
    FROM book_shelves
    GROUP BY displayed_shelf
  `);
}

async function findFinishedYears(
  client: RawQueryClient,
  accountId: string,
): Promise<number[]> {
  const rows = await client.$queryRaw<{ year: number }[]>(Prisma.sql`
    SELECT DISTINCT EXTRACT(YEAR FROM r.finished_on)::int AS year
    FROM reading r
    JOIN library_item li ON li.id = r.library_item_id
    WHERE li.account_id = ${accountId}
      AND r.status = ${ReadingStatus.FINISHED}
      AND r.finished_on IS NOT NULL
    ORDER BY year DESC
  `);
  return rows.map((row) => row.year);
}

async function countFinishedReadingsForYear(
  client: RawQueryClient,
  accountId: string,
  year: number,
): Promise<Result<number>> {
  if (!Number.isInteger(year) || year < 1 || year > 9999) {
    return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
  }
  const startDay = `${String(year).padStart(4, '0')}-01-01`;
  const endDay = `${String(year + 1).padStart(4, '0')}-01-01`;
  const rows = await client.$queryRaw<{ count: number }[]>(Prisma.sql`
    SELECT COUNT(*)::int AS count
    FROM reading r
    JOIN library_item li ON li.id = r.library_item_id
    WHERE li.account_id = ${accountId}
      AND r.status = ${ReadingStatus.FINISHED}
      AND r.finished_on IS NOT NULL
      AND r.finished_on >= ${startDay}::date
      AND r.finished_on < ${endDay}::date
  `);
  return Result.ok(rows[0]?.count ?? 0);
}

/** Prisma query reading a member's shelves, sample cards, counts, and yearly finished count. */
@Injectable()
export class LibraryShelvesPrisma implements FindLibraryShelvesQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    accountId: string,
    year: number,
  ): Promise<Result<LibraryShelvesRowsDTO>> {
    return Result.tryAsync(async () => {
      const [
        countRows,
        readingRows,
        toReadRows,
        finishedRows,
        finishedThisYear,
      ] = await Promise.all([
        findShelfCounts(this.prisma.client, accountId),
        this.findReadingCards(accountId),
        this.findToReadSample(accountId),
        this.findRecentFinished(accountId),
        countFinishedReadingsForYear(this.prisma.client, accountId, year),
      ]);

      const counts = toCountsDTO(countRows);
      const reading = Result.combine(readingRows.map(toReadingCardDTO));
      const toReadSample = Result.combine(toReadRows.map(toToReadCardDTO));
      const recentFinished = Result.combine(
        finishedRows.map(toFinishedCardDTO),
      );
      const combined = Result.combine([
        counts,
        reading,
        toReadSample,
        recentFinished,
        finishedThisYear,
      ]);
      if (combined.isFailure) {
        return Result.fail(combined.errors);
      }

      return Result.ok({
        reading: [...reading.instance],
        toReadSample: [...toReadSample.instance],
        recentFinished: [...recentFinished.instance],
        counts: counts.instance,
        finishedThisYear: finishedThisYear.instance,
        year,
      });
    });
  }

  private findReadingCards(accountId: string): Promise<ReadingCardRow[]> {
    return this.prisma.client.$queryRaw<ReadingCardRow[]>(Prisma.sql`
      ${bookShelvesCte(accountId)}
      SELECT
        book_id AS "bookId",
        work_id AS "workId",
        displayed_shelf AS "displayedShelf",
        open_reading_id AS "readingId",
        open_reading_number AS "readingNumber",
        open_progress_kind AS "progressKind",
        open_progress_value AS "progressValue",
        open_total_pages AS "totalPages",
        open_started_on::text AS "startedOn",
        open_started_on_precision AS "startedOnPrecision",
        open_status_changed_at AS "statusChangedAt"
      FROM book_shelves
      WHERE displayed_shelf = ${DisplayedShelf.READING}
      ORDER BY open_status_changed_at DESC, book_id DESC
    `);
  }

  private findToReadSample(accountId: string): Promise<BaseCardRow[]> {
    return this.prisma.client.$queryRaw<BaseCardRow[]>(Prisma.sql`
      ${bookShelvesCte(accountId)}
      SELECT
        book_id AS "bookId",
        work_id AS "workId",
        displayed_shelf AS "displayedShelf"
      FROM book_shelves
      WHERE displayed_shelf = ${DisplayedShelf.TO_READ}
      ORDER BY updated_at DESC, book_id DESC
      LIMIT ${TO_READ_SAMPLE_SIZE}
    `);
  }

  private findRecentFinished(accountId: string): Promise<FinishedCardRow[]> {
    return this.prisma.client.$queryRaw<FinishedCardRow[]>(Prisma.sql`
      ${bookShelvesCte(accountId)}
      SELECT
        book_id AS "bookId",
        work_id AS "workId",
        displayed_shelf AS "displayedShelf",
        latest_finished_on::text AS "finishedOn",
        latest_finished_on_precision AS "finishedOnPrecision"
      FROM book_shelves
      WHERE displayed_shelf = ${DisplayedShelf.FINISHED}
      ORDER BY latest_finished_on DESC NULLS LAST, latest_status_changed_at DESC, book_id DESC
      LIMIT ${RECENT_FINISHED_SIZE}
    `);
  }
}

/** Prisma query reading a paginated slice of a member's books by shelf or by completion year. */
@Injectable()
export class LibraryBooksPrisma implements FindLibraryBooksQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    filter: FindLibraryBooksFilter,
  ): Promise<Result<LibraryBooksRowsDTO>> {
    if (!Number.isSafeInteger(filter.page) || filter.page < 1) {
      return Result.fail('INVALID_POSITIVE_INTEGER');
    }
    if (!Number.isSafeInteger(filter.pageSize) || filter.pageSize < 1) {
      return Result.fail('INVALID_POSITIVE_INTEGER');
    }
    if (
      filter.year !== undefined &&
      (!Number.isInteger(filter.year) ||
        filter.year < MIN_FILTER_YEAR ||
        filter.year > MAX_FILTER_YEAR)
    ) {
      return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
    }

    return Result.tryAsync(() =>
      this.prisma.client.$transaction(
        async (tx) => {
          const countRows = await findShelfCounts(tx, filter.accountId);
          const years = await findFinishedYears(tx, filter.accountId);
          const counts = toCountsDTO(countRows);
          if (counts.isFailure) {
            return Result.fail<LibraryBooksRowsDTO>(counts.errors);
          }

          if (filter.year !== undefined) {
            return this.loadYearPage(tx, filter, counts.instance, years);
          }
          return this.loadShelfPage(tx, filter, counts.instance, years);
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
      ),
    );
  }

  private async loadShelfPage(
    tx: RawQueryClient,
    filter: FindLibraryBooksFilter,
    counts: Record<DisplayedShelf, number>,
    years: number[],
  ): Promise<Result<LibraryBooksRowsDTO>> {
    const total =
      filter.shelf !== undefined
        ? counts[filter.shelf]
        : Object.values(counts).reduce((sum, count) => sum + count, 0);
    const offset = (filter.page - 1) * filter.pageSize;
    const rows =
      offset < total
        ? await this.findBooksPage(
            tx,
            filter.accountId,
            filter.shelf,
            filter.pageSize,
            offset,
          )
        : [];
    const items = Result.combine(rows.map(toBookListCardDTO));
    if (items.isFailure) {
      return Result.fail(items.errors);
    }

    return Result.ok({
      items: [...items.instance],
      page: filter.page,
      pageSize: filter.pageSize,
      total,
      counts,
      years,
    });
  }

  private async loadYearPage(
    tx: RawQueryClient,
    filter: FindLibraryBooksFilter,
    counts: Record<DisplayedShelf, number>,
    years: number[],
  ): Promise<Result<LibraryBooksRowsDTO>> {
    const year = filter.year!;
    const finishedCount = await countFinishedReadingsForYear(
      tx,
      filter.accountId,
      year,
    );
    if (finishedCount.isFailure) {
      return Result.fail(finishedCount.errors);
    }

    const total = finishedCount.instance;
    const offset = (filter.page - 1) * filter.pageSize;
    const rows =
      offset < total
        ? await this.findYearReadingsPage(
            tx,
            filter.accountId,
            year,
            filter.pageSize,
            offset,
          )
        : [];
    const items = Result.combine(rows.map(toYearReadingCardDTO));
    if (items.isFailure) {
      return Result.fail(items.errors);
    }

    return Result.ok({
      items: [...items.instance],
      page: filter.page,
      pageSize: filter.pageSize,
      total,
      counts,
      years,
      finishedInYear: total,
    });
  }

  private findBooksPage(
    tx: RawQueryClient,
    accountId: string,
    shelf: DisplayedShelf | undefined,
    pageSize: number,
    offset: number,
  ): Promise<BookListCardRow[]> {
    const shelfPredicate =
      shelf === undefined
        ? Prisma.sql`TRUE`
        : Prisma.sql`displayed_shelf = ${shelf}`;
    return tx.$queryRaw<BookListCardRow[]>(Prisma.sql`
      ${bookShelvesCte(accountId)}
      SELECT
        book_id AS "bookId",
        work_id AS "workId",
        displayed_shelf AS "displayedShelf",
        open_reading_id AS "readingId",
        open_reading_number AS "readingNumber",
        open_progress_kind AS "progressKind",
        open_progress_value AS "progressValue",
        open_total_pages AS "totalPages",
        open_started_on::text AS "startedOn",
        open_started_on_precision AS "startedOnPrecision",
        open_status_changed_at AS "statusChangedAt",
        latest_finished_on::text AS "finishedOn",
        latest_finished_on_precision AS "finishedOnPrecision"
      FROM book_shelves
      WHERE ${shelfPredicate}
      ORDER BY updated_at DESC, book_id DESC
      LIMIT ${pageSize}
      OFFSET ${offset}
    `);
  }

  private findYearReadingsPage(
    tx: RawQueryClient,
    accountId: string,
    year: number,
    pageSize: number,
    offset: number,
  ): Promise<YearReadingCardRow[]> {
    const startDay = `${String(year).padStart(4, '0')}-01-01`;
    const endDay = `${String(year + 1).padStart(4, '0')}-01-01`;
    return tx.$queryRaw<YearReadingCardRow[]>(Prisma.sql`
      ${bookShelvesCte(accountId)}
      SELECT
        bs.book_id AS "bookId",
        bs.work_id AS "workId",
        bs.displayed_shelf AS "displayedShelf",
        bs.open_reading_id AS "openReadingId",
        rr.id AS "readingId",
        rr.reading_number AS "readingNumber",
        rr.progress_kind AS "progressKind",
        rr.progress_value AS "progressValue",
        rr.total_pages AS "totalPages",
        rr.started_on::text AS "startedOn",
        rr.started_on_precision AS "startedOnPrecision",
        rr.status_changed_at AS "statusChangedAt",
        rr.finished_on::text AS "finishedOn",
        rr.finished_on_precision AS "finishedOnPrecision"
      FROM ranked_readings rr
      JOIN book_shelves bs ON bs.book_id = rr.library_item_id
      WHERE rr.status = ${ReadingStatus.FINISHED}
        AND rr.finished_on IS NOT NULL
        AND rr.finished_on >= ${startDay}::date
        AND rr.finished_on < ${endDay}::date
      ORDER BY rr.finished_on DESC, rr.status_changed_at DESC, rr.id DESC
      LIMIT ${pageSize}
      OFFSET ${offset}
    `);
  }
}

/** Prisma query checking which requested catalog works belong to a member's library. */
@Injectable()
export class OwnedWorksPrisma implements FindOwnedWorksQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    accountId: string,
    workIds: string[],
  ): Promise<Result<OwnedWorkDTO[]>> {
    return Result.tryAsync(async () => {
      const uniqueIds = [...new Set(workIds)];
      if (uniqueIds.length === 0) {
        return Result.ok([]);
      }

      const rows = await this.prisma.client.$queryRaw<
        OwnedWorkRow[]
      >(Prisma.sql`
        ${bookShelvesCte(accountId, uniqueIds)}
        SELECT
          bs.book_id AS "bookId",
          bs.work_id AS "workId",
          bs.displayed_shelf AS "displayedShelf",
          EXISTS (
            SELECT 1
            FROM reading fr
            WHERE fr.library_item_id = bs.book_id
              AND fr.status = ${ReadingStatus.FINISHED}
          ) AS "hasFinishedReading"
        FROM book_shelves bs
      `);

      const mapped = Result.combine(rows.map(toOwnedWorkDTO));
      return mapped.isFailure
        ? Result.fail<OwnedWorkDTO[]>(mapped.errors)
        : Result.ok([...mapped.instance]);
    });
  }
}

interface ShelfStatusRow {
  bookId: string;
  displayedShelf: string | null;
  readingStatus: string | null;
  progressKind: string | null;
  progressValue: number | null;
  totalPages: number | null;
  readingUpdatedAt: Date | string | null;
}

function percentOfProgress(
  kind: string | null,
  value: number | null,
  totalPages: number | null,
): number | null {
  if (kind === null || value === null) {
    return null;
  }
  if (kind === 'percent') {
    return Math.min(100, Math.max(0, Math.round(value)));
  }
  if (kind !== 'page' || totalPages === null || totalPages <= 0) {
    return null;
  }
  return Math.min(100, Math.max(0, Math.round((value / totalPages) * 100)));
}

function toShelfStatusDTO(row: ShelfStatusRow): Result<ShelfStatusDTO> {
  const displayedShelf = parseDisplayedShelf(row.displayedShelf);
  if (displayedShelf.isFailure) {
    return Result.fail(displayedShelf.errors);
  }
  if (row.readingStatus === null || row.readingUpdatedAt === null) {
    return Result.ok({
      bookId: row.bookId,
      displayedShelf: displayedShelf.instance,
      reading: null,
    });
  }
  return Result.ok({
    bookId: row.bookId,
    displayedShelf: displayedShelf.instance,
    reading: {
      status: row.readingStatus as ReadingStatus,
      progressPercent: percentOfProgress(
        row.progressKind,
        row.progressValue,
        row.totalPages,
      ),
      updatedAt: formatInstant(row.readingUpdatedAt),
    },
  });
}

/** Prisma query reading the member's shelf status of one catalog work and its most recently updated reading. */
@Injectable()
export class ShelfStatusPrisma implements FindShelfStatusQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    accountId: string,
    workId: string,
  ): Promise<Result<ShelfStatusDTO | null>> {
    return Result.tryAsync(async () => {
      const rows = await this.prisma.client.$queryRaw<
        ShelfStatusRow[]
      >(Prisma.sql`
        ${bookShelvesCte(accountId, [workId])}
        SELECT
          bs.book_id AS "bookId",
          bs.displayed_shelf AS "displayedShelf",
          lr.status AS "readingStatus",
          lr.progress_kind AS "progressKind",
          lr.progress_value AS "progressValue",
          lr.total_pages AS "totalPages",
          lr.updated_at AS "readingUpdatedAt"
        FROM book_shelves bs
        LEFT JOIN LATERAL (
          SELECT r.status, r.progress_kind, r.progress_value, r.total_pages, r.updated_at
          FROM reading r
          WHERE r.library_item_id = bs.book_id
          ORDER BY r.updated_at DESC, r.id DESC
          LIMIT 1
        ) lr ON TRUE
      `);

      const row = rows[0];
      if (row === undefined) {
        return Result.ok<ShelfStatusDTO | null>(null);
      }
      const mapped = toShelfStatusDTO(row);
      return mapped.isFailure
        ? Result.fail<ShelfStatusDTO | null>(mapped.errors)
        : Result.ok<ShelfStatusDTO | null>(mapped.instance);
    });
  }
}

/** Prisma query counting a member's finished readings (rereads included) in a calendar year. */
@Injectable()
export class FinishedReadingsCountPrisma implements CountFinishedReadingsQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(accountId: string, year: number): Promise<Result<number>> {
    return Result.tryAsync(() =>
      countFinishedReadingsForYear(this.prisma.client, accountId, year),
    );
  }
}

const VISIBILITIES: ReadonlySet<string> = new Set(Object.values(Visibility));

function toBookPageQuoteRow(
  row: Prisma.QuoteGetPayload<object>,
): Result<BookPageQuoteRow> {
  if (!VISIBILITIES.has(row.visibility)) {
    return Result.fail(LibraryErrors.VISIBILITY_INVALID);
  }
  return Result.ok({
    quoteId: row.id,
    ...(row.readingId !== null ? { readingId: row.readingId } : {}),
    text: row.text,
    page: row.page,
    visibility: row.visibility as Visibility,
    createdAt: row.createdAt,
  });
}

/** Prisma query reading a single owned library item, its readings, and its non-deleted quotes for the book page. */
@Injectable()
export class BookPagePrisma implements FindBookPageQuery {
  constructor(
    private readonly libraryItems: LibraryItemPrisma,
    private readonly prisma: PrismaService,
  ) {}

  async execute(
    accountId: string,
    bookId: string,
  ): Promise<Result<BookPageData | null>> {
    return Result.tryAsync(() =>
      this.prisma.client.$transaction(
        async (tx) => {
          const found = await this.libraryItems.findById(bookId, {
            client: tx,
          });
          if (found.isFailure) {
            return Result.fail<BookPageData | null>(found.errors);
          }
          const item = found.instance;
          if (item === null || item.accountId !== accountId) {
            return Result.ok<BookPageData | null>(null);
          }

          const rows = await tx.quote.findMany({
            where: { libraryItemId: item.id, deletedAt: null },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          });
          const quotes = Result.combine(rows.map(toBookPageQuoteRow));
          if (quotes.isFailure) {
            return Result.fail<BookPageData | null>(quotes.errors);
          }
          return Result.ok<BookPageData | null>({
            item,
            quotes: [...quotes.instance],
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead },
      ),
    );
  }
}
