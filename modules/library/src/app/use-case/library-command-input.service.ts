import { Id, Result } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import {
  type LibraryItem,
  type LibraryItemRepository,
  type LibraryUndoValue,
  type Reading,
  ReadingDate,
} from '../../library-item';
import type { Quote, QuoteRepository } from '../../quote';
import type { LibraryChangeDTO } from '../dto';

/** Pure input-parsing, ownership, and output helpers shared across library command use cases. */
export class LibraryCommandInput {
  static requireId(raw: string): Result<string> {
    if (typeof raw !== 'string' || raw.trim() === '') {
      return Result.fail('INVALID_ID');
    }
    const parsed = Id.tryCreate(raw);
    return parsed.isFailure ? parsed.withFail : Result.ok(parsed.instance.value);
  }

  static optionalId(raw: string | undefined): Result<string | null> {
    if (raw === undefined) {
      return Result.ok<string | null>(null);
    }
    if (typeof raw !== 'string') {
      return Result.fail('INVALID_ID');
    }
    if (raw.trim() === '') {
      return Result.ok<string | null>(null);
    }
    const parsed = Id.tryCreate(raw);
    return parsed.isFailure ? parsed.withFail : Result.ok<string | null>(parsed.instance.value);
  }

  static validateReadingDate(raw: string, now: Date): Result<string> {
    const parsed = ReadingDate.tryCreate(raw);
    if (parsed.isFailure) {
      return parsed.withFail;
    }
    if (parsed.instance.isInFutureOf(now)) {
      return Result.fail(LibraryErrors.READING_DATE_IN_FUTURE);
    }
    return Result.ok(parsed.instance.value);
  }

  static parseEnum<T extends string>(enumObject: Record<string, T>, raw: unknown, errorCode: string): Result<T> {
    const match = Object.values(enumObject).find((candidate) => candidate === raw);
    return match === undefined ? Result.fail(errorCode) : Result.ok(match);
  }

  static requireIds(accountId: string, targetId: string): Result<{ accountId: string; targetId: string }> {
    const parsedAccountId = LibraryCommandInput.requireId(accountId);
    const parsedTargetId = LibraryCommandInput.requireId(targetId);
    const combined = Result.combine([parsedAccountId, parsedTargetId]);
    if (combined.isFailure) {
      return Result.fail(combined.errors!);
    }
    return Result.ok({ accountId: parsedAccountId.instance, targetId: parsedTargetId.instance });
  }

  static ensureOwned(found: Result<LibraryItem | null>, accountId: string, notFoundCode: string): Result<LibraryItem> {
    if (found.isFailure) {
      return Result.fail(found.errors!);
    }
    if (found.instance === null || found.instance.accountId !== accountId) {
      return Result.fail(notFoundCode);
    }
    return Result.ok(found.instance);
  }

  static async loadOwnedBook(
    items: LibraryItemRepository,
    bookId: string,
    accountId: string,
  ): Promise<Result<LibraryItem>> {
    const found = await items.findById(bookId);
    return LibraryCommandInput.ensureOwned(found, accountId, LibraryErrors.BOOK_NOT_FOUND);
  }

  static async loadOwnedByReadingId(
    items: LibraryItemRepository,
    readingId: string,
    accountId: string,
  ): Promise<Result<LibraryItem>> {
    const found = await items.findByReadingId(readingId);
    return LibraryCommandInput.ensureOwned(found, accountId, LibraryErrors.READING_NOT_FOUND);
  }

  static async loadOwnedQuote(
    quotes: QuoteRepository,
    quoteId: string,
    accountId: string,
    options: { includeDeleted?: boolean } = {},
  ): Promise<Result<Quote>> {
    const found = await quotes.findById(quoteId);
    if (found.isFailure) {
      return Result.fail(found.errors!);
    }
    const quote = found.instance;
    if (quote === null || quote.accountId !== accountId || (!options.includeDeleted && quote.isDeleted)) {
      return Result.fail(LibraryErrors.QUOTE_NOT_FOUND);
    }
    return Result.ok(quote);
  }

  static ensurePageWithinReadingTotal(reading: Reading | undefined, page: number): Result<void> {
    if (reading?.totalPages !== undefined && page > reading.totalPages) {
      return Result.fail(LibraryErrors.QUOTE_PAGE_OVER_TOTAL);
    }
    return Result.ok();
  }

  static toChangeDTO(book: LibraryItem, undo: LibraryUndoValue | null): LibraryChangeDTO {
    return {
      bookId: book.id,
      displayedShelf: book.displayedShelf,
      undo,
    };
  }
}
