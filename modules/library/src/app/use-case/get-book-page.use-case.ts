import type { FindWorkSummariesQuery, WorkSummaryDTO } from '@literaclubs/catalog';
import { Result, UseCase } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import type { LibraryItem, Reading } from '../../library-item';
import type { BookPageDTO, BookPageQuoteDTO, BookPageReadingDTO } from '../dto';
import type { BookPageData, BookPageQuoteRow, FindBookPageQuery } from '../provider';
import { LibraryCommandInput } from './library-command-input.service';

export interface GetBookPageInput {
  accountId: string;
  bookId: string;
  readingNumber?: number;
}

export type GetBookPageOutput = BookPageDTO;

function toReadingDTO(reading: Reading, number: number): BookPageReadingDTO {
  return {
    readingId: reading.id,
    number,
    status: reading.status,
    editionId: reading.editionId,
    totalPages: reading.totalPages,
    startedOn: reading.startedOn,
    finishedOn: reading.finishedOn,
    progress: reading.progress,
    rating: reading.rating,
    ratingVisibility: reading.ratingVisibility,
    clubId: reading.clubId,
    clubReadingId: reading.clubReadingId,
    isUndated: reading.isUndated,
  };
}

function toQuoteDTO(item: LibraryItem, quote: BookPageQuoteRow): BookPageQuoteDTO {
  const readingNumber = quote.readingId !== undefined ? item.numberOf(quote.readingId) : 0;
  return {
    quoteId: quote.quoteId,
    ...(quote.readingId !== undefined ? { readingId: quote.readingId } : {}),
    ...(readingNumber > 0 ? { readingNumber } : {}),
    text: quote.text,
    page: quote.page,
    visibility: quote.visibility,
    createdAt: quote.createdAt.toISOString(),
  };
}

/** Reads a library book page with its catalog work summary, ordered readings, selected reading, and quotes. */
export class GetBookPage implements UseCase<GetBookPageInput, GetBookPageOutput> {
  constructor(
    private readonly bookPage: FindBookPageQuery,
    private readonly works: FindWorkSummariesQuery,
  ) {}

  async execute(input: GetBookPageInput): Promise<Result<GetBookPageOutput>> {
    const parsed = this.parseInput(input);
    if (parsed.isFailure) {
      return Result.fail(parsed.errors!);
    }

    const data = await this.loadOwnedBook(parsed.instance.accountId, parsed.instance.bookId);
    if (data.isFailure) {
      return Result.fail(data.errors!);
    }

    const selected = this.selectReading(data.instance.item, parsed.instance.readingNumber);
    if (selected.isFailure) {
      return Result.fail(selected.errors!);
    }

    const work = await this.loadWorkSummary(data.instance.item.workId);
    if (work.isFailure) {
      return Result.fail(work.errors!);
    }

    return Result.ok(this.toBookPageDTO(data.instance, work.instance, selected.instance));
  }

  private parseInput(input: GetBookPageInput): Result<{
    accountId: string;
    bookId: string;
    readingNumber: number | undefined;
  }> {
    const ids = LibraryCommandInput.requireIds(input.accountId, input.bookId);
    const readingNumber = this.parseReadingNumber(input.readingNumber);
    const combined = Result.combine([ids, readingNumber]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }
    return Result.ok({
      accountId: ids.instance.accountId,
      bookId: ids.instance.targetId,
      readingNumber: readingNumber.instance ?? undefined,
    });
  }

  private parseReadingNumber(raw: number | undefined): Result<number | null> {
    if (raw === undefined) {
      return Result.ok<number | null>(null);
    }
    if (!Number.isInteger(raw) || raw < 1) {
      return Result.fail(LibraryErrors.READING_NUMBER_INVALID);
    }
    return Result.ok<number | null>(raw);
  }

  private async loadOwnedBook(accountId: string, bookId: string): Promise<Result<BookPageData>> {
    const found = await this.bookPage.execute(accountId, bookId);
    if (found.isFailure) {
      return Result.fail(found.errors!);
    }
    const data = found.instance;
    if (data === null || data.item.accountId !== accountId) {
      return Result.fail(LibraryErrors.BOOK_NOT_FOUND);
    }
    return Result.ok(data);
  }

  private selectReading(
    item: LibraryItem,
    readingNumber: number | undefined,
  ): Result<(BookPageReadingDTO & { notes?: string }) | null> {
    const ordered = item.orderedReadings;
    if (readingNumber !== undefined) {
      const target = ordered[readingNumber - 1];
      if (target === undefined) {
        return Result.fail(LibraryErrors.READING_NUMBER_INVALID);
      }
      return Result.ok(this.toSelectedDTO(target, readingNumber));
    }

    const open = item.openReading;
    if (open !== undefined) {
      const openIndex = ordered.findIndex((reading) => reading.id === open.id);
      return Result.ok(this.toSelectedDTO(open, openIndex + 1));
    }

    const latest = ordered[ordered.length - 1];
    if (latest === undefined) {
      return Result.ok(null);
    }
    return Result.ok(this.toSelectedDTO(latest, ordered.length));
  }

  private toSelectedDTO(reading: Reading, number: number): BookPageReadingDTO & { notes?: string } {
    const base = toReadingDTO(reading, number);
    return reading.notes !== undefined ? { ...base, notes: reading.notes } : base;
  }

  private async loadWorkSummary(workId: string): Promise<Result<WorkSummaryDTO>> {
    const summaries = await this.works.execute([workId]);
    if (summaries.isFailure) {
      return Result.fail(summaries.errors!);
    }
    const match = summaries.instance.find((summary) => summary.workId === workId);
    if (match === undefined) {
      return Result.fail(LibraryErrors.WORK_NOT_FOUND);
    }
    return Result.ok(match);
  }

  private toBookPageDTO(
    data: BookPageData,
    work: WorkSummaryDTO,
    selected: (BookPageReadingDTO & { notes?: string }) | null,
  ): BookPageDTO {
    const { item, quotes } = data;
    return {
      bookId: item.id,
      work,
      displayedShelf: item.displayedShelf,
      preferredEditionId: item.preferredEditionId,
      rereadCount: item.rereadCount,
      readings: item.orderedReadings.map((reading, index) => toReadingDTO(reading, index + 1)),
      selected,
      quotes: quotes.map((quote) => toQuoteDTO(item, quote)),
    };
  }
}
