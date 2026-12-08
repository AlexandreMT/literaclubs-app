import type { FindWorkSummariesQuery, WorkSummaryDTO } from '@literaclubs/catalog';
import { PartialDateErrors, PositiveInteger, Result, UseCase } from '@literaclubs/shared';
import { LIBRARY_BOOKS_PAGE_SIZE } from '../../library.constant';
import { LibraryErrors } from '../../library.errors';
import { DisplayedShelf } from '../../library-item';
import type { LibraryBooksDTO, LibraryBooksRowsDTO } from '../dto';
import type { FindLibraryBooksFilter, FindLibraryBooksQuery } from '../provider';
import { LibraryCardSummaries } from './library-card-summaries.service';
import { LibraryCommandInput } from './library-command-input.service';

const MIN_YEAR = 1000;
const MAX_YEAR = 9999;

export interface ListLibraryBooksInput {
  accountId: string;
  shelf?: DisplayedShelf;
  year?: number;
  page?: number;
}

export type ListLibraryBooksOutput = LibraryBooksDTO;

function parseShelf(raw: DisplayedShelf | undefined): Result<DisplayedShelf | undefined> {
  if (raw === undefined) {
    return Result.ok<DisplayedShelf | undefined>(undefined);
  }
  return LibraryCommandInput.parseEnum(DisplayedShelf, raw, LibraryErrors.SHELF_INVALID);
}

function parseYear(raw: number | undefined): Result<number | undefined> {
  if (raw === undefined) {
    return Result.ok<number | undefined>(undefined);
  }
  if (!Number.isInteger(raw) || raw < MIN_YEAR || raw > MAX_YEAR) {
    return Result.fail(PartialDateErrors.INVALID_PARTIAL_DATE);
  }
  return Result.ok<number | undefined>(raw);
}

function parsePage(raw: number | undefined): Result<number> {
  if (raw === undefined) {
    return Result.ok(1);
  }
  if (!Number.isSafeInteger(raw)) {
    return Result.fail('INVALID_POSITIVE_INTEGER');
  }
  const parsed = PositiveInteger.tryCreate(raw);
  return parsed.isFailure ? parsed.withFail : Result.ok(parsed.instance.value);
}

/** Joins catalog work summaries onto a paginated slice of the member's books or yearly finished readings. */
export class ListLibraryBooks implements UseCase<ListLibraryBooksInput, ListLibraryBooksOutput> {
  constructor(
    private readonly rows: FindLibraryBooksQuery,
    private readonly works: FindWorkSummariesQuery,
  ) {}

  async execute(input: ListLibraryBooksInput): Promise<Result<ListLibraryBooksOutput>> {
    const filter = this.parseFilter(input);
    if (filter.isFailure) {
      return Result.fail(filter.errors!);
    }

    const books = await this.rows.execute(filter.instance);
    if (books.isFailure) {
      return Result.fail(books.errors!);
    }

    const summaries = await this.loadSummaries(books.instance);
    if (summaries.isFailure) {
      return Result.fail(summaries.errors!);
    }

    return Result.ok(this.mergeBooks(books.instance, summaries.instance));
  }

  private parseFilter(input: ListLibraryBooksInput): Result<FindLibraryBooksFilter> {
    const accountId = LibraryCommandInput.requireId(input.accountId);
    const shelf = parseShelf(input.shelf);
    const year = parseYear(input.year);
    const page = parsePage(input.page);
    const combined = Result.combine([accountId, shelf, year, page]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }

    return Result.ok({
      accountId: accountId.instance,
      shelf: shelf.instance ?? undefined,
      year: year.instance ?? undefined,
      page: page.instance,
      pageSize: LIBRARY_BOOKS_PAGE_SIZE,
    });
  }

  private async loadSummaries(books: LibraryBooksRowsDTO): Promise<Result<Map<string, WorkSummaryDTO>>> {
    const workIds = LibraryCardSummaries.uniqueWorkIds(books.items);
    if (workIds.length === 0) {
      return Result.ok(new Map());
    }

    const result = await this.works.execute(workIds);
    if (result.isFailure) {
      return Result.fail(result.errors!);
    }

    return Result.ok(LibraryCardSummaries.indexByWorkId(result.instance));
  }

  private mergeBooks(books: LibraryBooksRowsDTO, summaries: Map<string, WorkSummaryDTO>): LibraryBooksDTO {
    const merged: LibraryBooksDTO = {
      items: LibraryCardSummaries.attach(books.items, summaries),
      page: books.page,
      pageSize: books.pageSize,
      total: books.total,
      counts: { ...books.counts },
      years: [...books.years],
    };
    if (books.finishedInYear !== undefined) {
      merged.finishedInYear = books.finishedInYear;
    }
    return merged;
  }
}
