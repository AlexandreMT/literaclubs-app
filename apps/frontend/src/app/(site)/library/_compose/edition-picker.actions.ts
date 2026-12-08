'use server';

import type { EditionSummaryDTO } from '@literaclubs/catalog';
import { fetchWorkEditions, importByIsbn } from '@/modules/catalog/data/catalog-api.client';
import type { ActionResult } from '@/modules/library/data/library.actions';

/** Loads all catalog editions belonging to a work for the reading edition picker. */
export async function listEditionsAction(workId: string): Promise<ActionResult<EditionSummaryDTO[]>> {
  const result = await fetchWorkEditions(workId);
  return result.ok ? { ok: true, data: result.data } : { ok: false, errors: result.errors };
}

/** Imports an edition by ISBN, rejects editions of other works with `EDITION_NOT_OF_WORK`, and returns its summary. */
export async function importEditionAction(isbn: string, workId: string): Promise<ActionResult<EditionSummaryDTO>> {
  const imported = await importByIsbn(isbn.trim());
  if (!imported.ok) {
    return { ok: false, errors: imported.errors };
  }

  if (imported.data.workId !== workId) {
    return { ok: false, errors: ['EDITION_NOT_OF_WORK'] };
  }

  const editions = await fetchWorkEditions(workId);
  if (!editions.ok) {
    return { ok: false, errors: editions.errors };
  }

  const match = editions.data.find((edition) => edition.editionId === imported.data.editionId);
  if (!match) {
    return { ok: false, errors: ['DEFAULT_API_ERROR'] };
  }

  return { ok: true, data: match };
}
