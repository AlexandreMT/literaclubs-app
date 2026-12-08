import type { DisplayedShelf } from '../../library-item';
import type { LibraryBookCardDTO, LibraryBookCardRowDTO } from './library-book-card.dto';

/** Shelves read-model returned by `FindLibraryShelvesQuery` before joining catalog fields. */
export type LibraryShelvesRowsDTO = {
  reading: LibraryBookCardRowDTO[];
  toReadSample: LibraryBookCardRowDTO[];
  recentFinished: LibraryBookCardRowDTO[];
  counts: Record<DisplayedShelf, number>;
  finishedThisYear: number;
  year: number;
};

/** Shelves read-model returned by `GetLibraryShelves` with catalog summaries attached. */
export type LibraryShelvesDTO = {
  reading: LibraryBookCardDTO[];
  toReadSample: LibraryBookCardDTO[];
  recentFinished: LibraryBookCardDTO[];
  counts: Record<DisplayedShelf, number>;
  finishedThisYear: number;
  year: number;
};
