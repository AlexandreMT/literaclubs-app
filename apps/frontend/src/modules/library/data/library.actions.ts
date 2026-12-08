'use server';

import type { LibraryChangeDTO, LibraryUndoValue, Shelf } from '@literaclubs/library';
import type { ApiResult } from '@/shared/api/authenticated-api.client';
import {
  deleteBook,
  postBookReading,
  postBookUndo,
  putBookShelf,
  putReadingStatus,
  type ChangeReadingStatusRequest,
} from './library-api.client';

export type ActionResult<T> = { ok: true; data: T } | { ok: false; errors: string[] };

export async function removeBookAction(bookId: string): Promise<ActionResult<null>> {
  return actionResultOf(await deleteBook(bookId));
}

export async function moveToShelfAction(bookId: string, shelf: `${Shelf}`): Promise<ActionResult<LibraryChangeDTO>> {
  return actionResultOf(await putBookShelf(bookId, { shelf }));
}

export async function startReadingAction(
  bookId: string,
  input: { startedOn: string; editionId?: string },
): Promise<ActionResult<LibraryChangeDTO>> {
  return actionResultOf(
    await postBookReading(bookId, {
      kind: 'start',
      startedOn: input.startedOn,
      ...(input.editionId !== undefined ? { editionId: input.editionId } : {}),
    }),
  );
}

export async function markReadAction(
  bookId: string,
  input?: { finishedOn?: string },
): Promise<ActionResult<LibraryChangeDTO>> {
  return actionResultOf(
    await postBookReading(bookId, {
      kind: 'read',
      ...(input?.finishedOn !== undefined ? { finishedOn: input.finishedOn } : {}),
    }),
  );
}

export async function changeStatusAction(
  readingId: string,
  input: ChangeReadingStatusRequest,
): Promise<ActionResult<LibraryChangeDTO>> {
  return actionResultOf(
    await putReadingStatus(readingId, {
      status: input.status,
      ...(input.finishedOn !== undefined ? { finishedOn: input.finishedOn } : {}),
    }),
  );
}

export async function undoAction(bookId: string, undo: LibraryUndoValue): Promise<ActionResult<LibraryChangeDTO>> {
  return actionResultOf(await postBookUndo(bookId, { undo }));
}

function actionResultOf<T>(result: ApiResult<T>): ActionResult<T> {
  return result.ok ? { ok: true, data: result.data } : { ok: false, errors: result.errors };
}
