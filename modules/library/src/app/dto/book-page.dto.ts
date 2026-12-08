import type { WorkSummaryDTO } from '@literaclubs/catalog';
import type { DisplayedShelf, ProgressValue, ReadingStatus, Visibility } from '../../library-item';

/** Single reading row displayed on the book page. */
export type BookPageReadingDTO = {
  readingId: string;
  number: number;
  status: ReadingStatus;
  editionId?: string;
  totalPages?: number;
  startedOn?: string;
  finishedOn?: string;
  progress?: ProgressValue;
  rating?: number;
  ratingVisibility: Visibility;
  clubId?: string;
  clubReadingId?: string;
  isUndated: boolean;
};

/** Non-deleted quote displayed on the book page, newest first. */
export type BookPageQuoteDTO = {
  quoteId: string;
  readingId?: string;
  readingNumber?: number;
  text: string;
  page: number;
  visibility: Visibility;
  createdAt: string;
};

/** Full book page payload with work summary, ordered readings, selected reading, and quotes. */
export type BookPageDTO = {
  bookId: string;
  work: WorkSummaryDTO;
  displayedShelf: DisplayedShelf;
  preferredEditionId?: string;
  rereadCount: number;
  readings: BookPageReadingDTO[];
  selected: (BookPageReadingDTO & { notes?: string }) | null;
  quotes: BookPageQuoteDTO[];
};
