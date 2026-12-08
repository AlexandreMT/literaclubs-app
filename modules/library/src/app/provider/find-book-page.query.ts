import { Result } from '@literaclubs/shared';
import type { LibraryItem, Visibility } from '../../library-item';

/** Stored quote fields returned by `FindBookPageQuery` before reading numbers are resolved. */
export type BookPageQuoteRow = {
  quoteId: string;
  readingId?: string;
  text: string;
  page: number;
  visibility: Visibility;
  createdAt: Date;
};

/** Loaded library item and its non-deleted quotes for a single book page. */
export type BookPageData = {
  item: LibraryItem;
  quotes: BookPageQuoteRow[];
};

/** Reads one owned library item with its readings and non-deleted quotes. */
export interface FindBookPageQuery {
  execute(accountId: string, bookId: string): Promise<Result<BookPageData | null>>;
}
