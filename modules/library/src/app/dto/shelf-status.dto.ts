import type { DisplayedShelf, ReadingStatus } from '../../library-item';

/** The signed-in member's shelf status of a catalog work, with the work's most recent reading (by `updatedAt`). */
export type ShelfStatusDTO = {
  bookId: string;
  displayedShelf: DisplayedShelf;
  reading: {
    status: ReadingStatus;
    progressPercent: number | null;
    updatedAt: string;
  } | null;
};
