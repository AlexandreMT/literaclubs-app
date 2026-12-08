import type { DisplayedShelf, LibraryUndoValue } from '../../library-item';

/** Output of commands that add or update a book in a member's library. */
export type LibraryChangeDTO = {
  bookId: string;
  displayedShelf: DisplayedShelf;
  undo: LibraryUndoValue | null;
};

/** Shelf or reading-status choice available when adding a work to the library. */
export type AddBookChoice = 'to_read' | 'reading' | 'read' | 'wishlist';
