'use server';

import type { CatalogSearchDTO, CatalogSearchRowDTO } from '@literaclubs/catalog';
import { addManualBook, importCandidate, searchCatalog } from '@/modules/catalog/data/catalog-api.client';

/** The book a club reading is about, as the search hands it over (`editionId` is `null` for a catalog work). */
export type ClubPickedBook = {
  workId: string;
  editionId: string | null;
  title: string;
  authors: string[];
  coverUrl: string | null;
  pageCount: number | null;
};

export type ClubBookSearchResult<T> = { ok: true; data: T } | { ok: false; errors: string[] };

export type ClubManualBookInput = { title: string; authors: string[]; pageCount?: number; isbn?: string };

/** Searches the catalog and the external sources; no shelf ownership, a club reading needs none. */
export async function searchCatalogAction(query: string): Promise<ClubBookSearchResult<CatalogSearchDTO>> {
  const result = await searchCatalog(query.trim());
  return result.ok ? { ok: true, data: result.data } : { ok: false, errors: result.errors };
}

/** Imports an external candidate into the catalog and answers it as the picked book. */
export async function importCandidateAction(
  candidate: CatalogSearchRowDTO,
): Promise<ClubBookSearchResult<ClubPickedBook>> {
  if (!candidate.external) return { ok: false, errors: ['WORK_NOT_FOUND'] };
  const imported = await importCandidate(candidate.external);
  if (!imported.ok) return { ok: false, errors: imported.errors };
  return {
    ok: true,
    data: {
      workId: imported.data.workId,
      editionId: imported.data.editionId,
      title: candidate.title,
      authors: candidate.authors,
      coverUrl: candidate.coverUrl ?? null,
      pageCount: candidate.pageCount ?? null,
    },
  };
}

/** Registers a book typed by hand in the catalog and answers it as the picked book. */
export async function addManualBookAction(values: ClubManualBookInput): Promise<ClubBookSearchResult<ClubPickedBook>> {
  const added = await addManualBook(values);
  if (!added.ok) return { ok: false, errors: added.errors };
  return {
    ok: true,
    data: {
      workId: added.data.workId,
      editionId: added.data.editionId,
      title: values.title,
      authors: values.authors,
      coverUrl: null,
      pageCount: values.pageCount ?? null,
    },
  };
}
