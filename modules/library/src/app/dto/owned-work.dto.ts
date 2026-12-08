import type { DisplayedShelf } from '../../library-item';

/** Ownership status of a catalog work in a member's library. */
export type OwnedWorkDTO = {
  workId: string;
  bookId: string;
  displayedShelf: DisplayedShelf;
  hasFinishedReading: boolean;
};
