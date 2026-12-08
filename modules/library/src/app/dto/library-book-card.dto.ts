import type { DisplayedShelf, ProgressValue } from '../../library-item';

/** Open-reading summary carried on an active reading card. */
export type LibraryBookCardReadingDTO = {
  readingId: string;
  number: number;
  progress?: ProgressValue;
  totalPages?: number;
  startedOn?: string;
  statusChangedAt: string;
};

/** Library fields of a book card before catalog title, authors, and cover are joined. */
export type LibraryBookCardRowDTO = {
  bookId: string;
  workId: string;
  displayedShelf: DisplayedShelf;
  openReadingId?: string;
  reading?: LibraryBookCardReadingDTO;
  finishedOn?: string;
};

/** Book card rendered on the shelves and book list screens. */
export type LibraryBookCardDTO = {
  bookId: string;
  workId: string;
  title: string;
  authors: string[];
  coverUrl?: string;
  displayedShelf: DisplayedShelf;
  openReadingId?: string;
  reading?: LibraryBookCardReadingDTO;
  finishedOn?: string;
};
