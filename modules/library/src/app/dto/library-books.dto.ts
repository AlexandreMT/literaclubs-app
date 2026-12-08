import type { DisplayedShelf } from '../../library-item';
import type { LibraryBookCardDTO, LibraryBookCardRowDTO } from './library-book-card.dto';

/** Books listing read-model returned by `FindLibraryBooksQuery` before joining catalog fields. */
export type LibraryBooksRowsDTO = {
  items: LibraryBookCardRowDTO[];
  page: number;
  pageSize: number;
  total: number;
  counts: Record<DisplayedShelf, number>;
  years: number[];
  finishedInYear?: number;
};

/** Books listing read-model returned by `ListLibraryBooks` with catalog summaries attached. */
export type LibraryBooksDTO = {
  items: LibraryBookCardDTO[];
  page: number;
  pageSize: number;
  total: number;
  counts: Record<DisplayedShelf, number>;
  years: number[];
  finishedInYear?: number;
};
