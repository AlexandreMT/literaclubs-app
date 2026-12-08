'use server';

import type { LibraryChangeDTO, LibraryUndoValue, ProgressValue, Shelf } from '@literaclubs/library';
import type { ApiResult } from '@/shared/api/authenticated-api.client';
import {
  deleteBook,
  deleteQuote,
  deleteReading,
  patchQuote,
  patchReading,
  postBookQuote,
  postBookReading,
  postBookUndo,
  postRestoreQuote,
  putBookShelf,
  putReadingNotes,
  putReadingProgress,
  putReadingRating,
  putReadingStatus,
  type ChangeReadingStatusRequest,
  type RateReadingRequest,
  type SaveQuoteRequest,
  type SavedQuoteDTO,
  type UpdateQuoteRequest,
  type UpdateReadingRequest,
} from './library-api.client';

export type { RateReadingRequest, SavedQuoteDTO, SaveQuoteRequest, UpdateQuoteRequest, UpdateReadingRequest };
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

export async function recordPastReadingAction(
  bookId: string,
  input?: { startedOn?: string; finishedOn?: string },
): Promise<ActionResult<LibraryChangeDTO>> {
  return actionResultOf(
    await postBookReading(bookId, {
      kind: 'past',
      ...(input?.startedOn !== undefined ? { startedOn: input.startedOn } : {}),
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

export async function updateReadingProgressAction(
  readingId: string,
  progress: ProgressValue,
): Promise<ActionResult<LibraryChangeDTO>> {
  return actionResultOf(await putReadingProgress(readingId, progress));
}

export async function updateReadingAction(
  readingId: string,
  patch: UpdateReadingRequest,
): Promise<ActionResult<LibraryChangeDTO>> {
  return actionResultOf(await patchReading(readingId, patch));
}

export async function updateReadingNotesAction(readingId: string, notes: string | null): Promise<ActionResult<null>> {
  return actionResultOf(await putReadingNotes(readingId, { notes }));
}

export async function deleteReadingAction(readingId: string): Promise<ActionResult<LibraryChangeDTO>> {
  return actionResultOf(await deleteReading(readingId));
}

export async function rateReadingAction(readingId: string, input: RateReadingRequest): Promise<ActionResult<null>> {
  return actionResultOf(await putReadingRating(readingId, { rating: input.rating, visibility: input.visibility }));
}

export async function saveQuoteAction(bookId: string, input: SaveQuoteRequest): Promise<ActionResult<SavedQuoteDTO>> {
  return actionResultOf(
    await postBookQuote(bookId, {
      ...(input.readingId !== undefined ? { readingId: input.readingId } : {}),
      text: input.text,
      page: input.page,
      visibility: input.visibility,
    }),
  );
}

export async function updateQuoteAction(quoteId: string, patch: UpdateQuoteRequest): Promise<ActionResult<null>> {
  return actionResultOf(await patchQuote(quoteId, patch));
}

export async function deleteQuoteAction(quoteId: string): Promise<ActionResult<null>> {
  return actionResultOf(await deleteQuote(quoteId));
}

export async function restoreQuoteAction(quoteId: string): Promise<ActionResult<null>> {
  return actionResultOf(await postRestoreQuote(quoteId));
}

export async function undoAction(bookId: string, undo: LibraryUndoValue): Promise<ActionResult<LibraryChangeDTO>> {
  return actionResultOf(await postBookUndo(bookId, { undo }));
}

function actionResultOf<T>(result: ApiResult<T>): ActionResult<T> {
  return result.ok ? { ok: true, data: result.data } : { ok: false, errors: result.errors };
}
