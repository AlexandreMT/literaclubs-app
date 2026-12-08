'use server';

import type { CatalogSearchRowDTO } from '@literaclubs/catalog';
import type { AddBookChoice, LibraryChangeDTO, OwnedWorkDTO } from '@literaclubs/library';
import { addManualBook, importCandidate, searchCatalog } from '@/modules/catalog/data/catalog-api.client';
import { fetchOwnership, postBook } from '@/modules/library/data/library-api.client';
import type { ApiFailure } from '@/shared/api/authenticated-api.client';

export type ActionResult<T> = { ok: true; data: T } | { ok: false; errors: string[]; existingBookId?: string };

export type CatalogSearchRowWithOwnedDTO = CatalogSearchRowDTO & {
  owned?: OwnedWorkDTO;
};

export type SearchBooksResultDTO = {
  rows: CatalogSearchRowWithOwnedDTO[];
  externalUnavailable: boolean;
};

export type AddSearchResultInput = {
  row: { workId?: string; external?: { provider: string; externalId: string } };
  choice: AddBookChoice;
  startedOn?: string;
  finishedOn?: string;
  readMoreThanOnce?: boolean;
};

export type AddManualBookActionInput = {
  title: string;
  authors: string[];
  pageCount?: number;
  isbn?: string;
  choice: AddBookChoice;
  startedOn?: string;
  finishedOn?: string;
  readMoreThanOnce?: boolean;
};

function extractExistingBookId(failure: ApiFailure): string | undefined {
  if (failure.status !== 409 && !failure.errors.includes('BOOK_ALREADY_IN_LIBRARY')) {
    return undefined;
  }

  for (const detail of failure.details) {
    if (
      typeof detail === 'object' &&
      detail !== null &&
      'bookId' in detail &&
      typeof detail.bookId === 'string' &&
      detail.bookId.length > 0
    ) {
      return detail.bookId;
    }
  }

  return undefined;
}

function libraryFailure(failure: ApiFailure): ActionResult<never> {
  const existingBookId = extractExistingBookId(failure);
  return {
    ok: false,
    errors: failure.errors,
    ...(existingBookId !== undefined ? { existingBookId } : {}),
  };
}

/** Searches catalog and external sources, then merges the signed-in member's shelf ownership for catalog hits. */
export async function searchBooksAction(q: string): Promise<ActionResult<SearchBooksResultDTO>> {
  const searchResult = await searchCatalog(q.trim());
  if (!searchResult.ok) {
    return { ok: false, errors: searchResult.errors };
  }

  const workIds = [
    ...new Set(
      searchResult.data.rows
        .map((row) => row.workId)
        .filter((workId): workId is string => typeof workId === 'string' && workId.length > 0),
    ),
  ];

  if (workIds.length === 0) {
    return {
      ok: true,
      data: {
        rows: searchResult.data.rows,
        externalUnavailable: searchResult.data.externalUnavailable,
      },
    };
  }

  const ownershipResult = await fetchOwnership(workIds);
  if (!ownershipResult.ok) {
    return { ok: false, errors: ownershipResult.errors };
  }

  const ownedByWorkId = new Map<string, OwnedWorkDTO>(ownershipResult.data.map((item) => [item.workId, item]));
  const rows: CatalogSearchRowWithOwnedDTO[] = searchResult.data.rows.map((row) => {
    const owned = row.workId ? ownedByWorkId.get(row.workId) : undefined;
    return owned ? { ...row, owned } : row;
  });

  return {
    ok: true,
    data: {
      rows,
      externalUnavailable: searchResult.data.externalUnavailable,
    },
  };
}

/** Imports an external candidate first when needed, then adds the work to the member's library. */
export async function addSearchResultAction(input: AddSearchResultInput): Promise<ActionResult<LibraryChangeDTO>> {
  let workId = input.row.workId;
  let editionId: string | undefined;

  if (!workId) {
    if (!input.row.external) {
      return { ok: false, errors: ['WORK_NOT_FOUND'] };
    }
    const imported = await importCandidate(input.row.external);
    if (!imported.ok) {
      return { ok: false, errors: imported.errors };
    }
    workId = imported.data.workId;
    editionId = imported.data.editionId;
  }

  const bookResult = await postBook({
    workId,
    ...(editionId !== undefined ? { editionId } : {}),
    choice: input.choice,
    ...(input.startedOn !== undefined ? { startedOn: input.startedOn } : {}),
    ...(input.finishedOn !== undefined ? { finishedOn: input.finishedOn } : {}),
    ...(input.readMoreThanOnce !== undefined ? { readMoreThanOnce: input.readMoreThanOnce } : {}),
  });

  return bookResult.ok ? { ok: true, data: bookResult.data } : libraryFailure(bookResult);
}

/** Registers a manual work/edition in the catalog, then adds it to the member's library. */
export async function addManualBookAction(input: AddManualBookActionInput): Promise<ActionResult<LibraryChangeDTO>> {
  const manualResult = await addManualBook({
    title: input.title,
    authors: input.authors,
    ...(input.pageCount !== undefined ? { pageCount: input.pageCount } : {}),
    ...(input.isbn !== undefined ? { isbn: input.isbn } : {}),
  });
  if (!manualResult.ok) {
    return { ok: false, errors: manualResult.errors };
  }

  const bookResult = await postBook({
    workId: manualResult.data.workId,
    editionId: manualResult.data.editionId,
    choice: input.choice,
    ...(input.startedOn !== undefined ? { startedOn: input.startedOn } : {}),
    ...(input.finishedOn !== undefined ? { finishedOn: input.finishedOn } : {}),
    ...(input.readMoreThanOnce !== undefined ? { readMoreThanOnce: input.readMoreThanOnce } : {}),
  });

  return bookResult.ok ? { ok: true, data: bookResult.data } : libraryFailure(bookResult);
}
