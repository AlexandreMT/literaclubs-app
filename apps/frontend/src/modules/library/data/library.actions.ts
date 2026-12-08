'use server';

import { deleteBook } from './library-api.client';

export type ActionResult<T> = { ok: true; data: T } | { ok: false; errors: string[] };

export async function removeBookAction(bookId: string): Promise<ActionResult<null>> {
  const result = await deleteBook(bookId);
  return result.ok ? { ok: true, data: null } : { ok: false, errors: result.errors };
}
