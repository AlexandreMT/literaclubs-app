'use client';

import { toast } from 'sonner';
import type { LibraryUndoValue } from '@literaclubs/library';
import { getErrorMessage } from '@/shared/i18n';
import { undoAction } from '../data/library.actions';

export type ShowUndoToastOptions = {
  message: string;
  undoLabel: string;
  bookId: string;
  undo: LibraryUndoValue | null;
  onUndone?: () => void;
};

/**
 * Shows the post-transition confirmation toast (state 3 of `library/a-estados.html`)
 * with a double-click-guarded "Desfazer" action that posts the server undo payload.
 */
export function showUndoToast({ message, undoLabel, bookId, undo, onUndone }: ShowUndoToastOptions): void {
  if (undo === null) {
    toast(message);
    return;
  }

  let pending = false;

  toast(message, {
    action: {
      label: undoLabel,
      onClick: () => {
        if (pending) return;
        pending = true;

        void undoAction(bookId, undo)
          .catch(() => null)
          .then((result) => {
            if (result === null || !result.ok) {
              pending = false;
              toast.error(getErrorMessage(result === null ? null : { errors: result.errors }));
              return;
            }
            onUndone?.();
          });
      },
    },
  });
}
