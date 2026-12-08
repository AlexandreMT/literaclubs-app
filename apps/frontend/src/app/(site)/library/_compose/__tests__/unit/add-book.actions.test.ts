import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { CatalogSearchDTO, ExternalProvider, ImportedBookDTO } from '@literaclubs/catalog';
import type { DisplayedShelf, LibraryChangeDTO, OwnedWorkDTO } from '@literaclubs/library';
import type { ApiResult } from '@/shared/api/authenticated-api.client';

const { searchCatalog, importCandidate, addManualBook, fetchOwnership, postBook } = vi.hoisted(() => ({
  searchCatalog: vi.fn<(q: string) => Promise<ApiResult<CatalogSearchDTO>>>(),
  importCandidate: vi.fn<(body: { provider: string; externalId: string }) => Promise<ApiResult<ImportedBookDTO>>>(),
  addManualBook:
    vi.fn<
      (body: {
        title: string;
        authors: string[];
        pageCount?: number;
        isbn?: string;
      }) => Promise<ApiResult<ImportedBookDTO>>
    >(),
  fetchOwnership: vi.fn<(workIds: string[]) => Promise<ApiResult<OwnedWorkDTO[]>>>(),
  postBook:
    vi.fn<
      (body: {
        workId: string;
        editionId?: string;
        choice: 'to_read' | 'reading' | 'read' | 'wishlist';
        startedOn?: string;
        finishedOn?: string;
        readMoreThanOnce?: boolean;
      }) => Promise<ApiResult<LibraryChangeDTO>>
    >(),
}));

vi.mock('@/modules/catalog/data/catalog-api.client', () => ({
  searchCatalog,
  importCandidate,
  addManualBook,
}));
vi.mock('@/modules/library/data/library-api.client', () => ({
  fetchOwnership,
  postBook,
}));

import { addManualBookAction, addSearchResultAction, searchBooksAction } from '../../add-book.actions';

beforeEach(() => {
  searchCatalog.mockReset();
  importCandidate.mockReset();
  addManualBook.mockReset();
  fetchOwnership.mockReset();
  postBook.mockReset();
});

describe('searchBooksAction', () => {
  test('searches catalog, fetches ownership for rows with workId, and merges owned status', async () => {
    searchCatalog.mockResolvedValue({
      ok: true,
      data: {
        rows: [
          {
            origin: 'catalog',
            workId: 'w-1',
            title: 'Grande Sertão: Veredas',
            authors: ['João Guimarães Rosa'],
            year: 1956,
            unreviewed: false,
          },
          {
            origin: 'external',
            external: { provider: 'open_library' as ExternalProvider, externalId: 'OL1M' },
            title: 'Os Sertões',
            authors: ['Euclides da Cunha'],
            year: 1902,
            unreviewed: false,
          },
          {
            origin: 'catalog',
            workId: 'w-2',
            title: 'O Sertanejo',
            authors: ['José de Alencar'],
            year: 1875,
            unreviewed: false,
          },
        ],
        externalUnavailable: false,
      },
    });
    const owned: OwnedWorkDTO = {
      workId: 'w-1',
      bookId: 'b-1',
      displayedShelf: 'to_read' as DisplayedShelf,
      hasFinishedReading: false,
    };
    fetchOwnership.mockResolvedValue({ ok: true, data: [owned] });

    const result = await searchBooksAction('  sertões  ');

    expect(searchCatalog).toHaveBeenCalledWith('sertões');
    expect(fetchOwnership).toHaveBeenCalledWith(['w-1', 'w-2']);
    expect(result).toEqual({
      ok: true,
      data: {
        externalUnavailable: false,
        rows: [
          {
            origin: 'catalog',
            workId: 'w-1',
            title: 'Grande Sertão: Veredas',
            authors: ['João Guimarães Rosa'],
            year: 1956,
            unreviewed: false,
            owned,
          },
          {
            origin: 'external',
            external: { provider: 'open_library' as ExternalProvider, externalId: 'OL1M' },
            title: 'Os Sertões',
            authors: ['Euclides da Cunha'],
            year: 1902,
            unreviewed: false,
          },
          {
            origin: 'catalog',
            workId: 'w-2',
            title: 'O Sertanejo',
            authors: ['José de Alencar'],
            year: 1875,
            unreviewed: false,
          },
        ],
      },
    });
  });

  test('skips fetchOwnership when no result row carries a workId', async () => {
    searchCatalog.mockResolvedValue({
      ok: true,
      data: {
        rows: [
          {
            origin: 'external',
            external: { provider: 'open_library' as ExternalProvider, externalId: 'OL1M' },
            title: 'Os Sertões',
            authors: ['Euclides da Cunha'],
            unreviewed: false,
          },
        ],
        externalUnavailable: true,
      },
    });

    const result = await searchBooksAction('sertões');

    expect(fetchOwnership).not.toHaveBeenCalled();
    expect(result).toEqual({
      ok: true,
      data: {
        rows: [
          {
            origin: 'external',
            external: { provider: 'open_library' as ExternalProvider, externalId: 'OL1M' },
            title: 'Os Sertões',
            authors: ['Euclides da Cunha'],
            unreviewed: false,
          },
        ],
        externalUnavailable: true,
      },
    });
  });

  test('propagates searchCatalog errors', async () => {
    searchCatalog.mockResolvedValue({
      ok: false,
      status: 400,
      errors: ['SEARCH_QUERY_TOO_SHORT'],
      details: [],
    });

    expect(await searchBooksAction('ab')).toEqual({ ok: false, errors: ['SEARCH_QUERY_TOO_SHORT'] });
    expect(fetchOwnership).not.toHaveBeenCalled();
  });

  test('propagates fetchOwnership errors', async () => {
    searchCatalog.mockResolvedValue({
      ok: true,
      data: {
        rows: [
          {
            origin: 'catalog',
            workId: 'w-1',
            title: 'Dom Casmurro',
            authors: ['Machado de Assis'],
            unreviewed: false,
          },
        ],
        externalUnavailable: false,
      },
    });
    fetchOwnership.mockResolvedValue({
      ok: false,
      status: 503,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });

    expect(await searchBooksAction('dom')).toEqual({ ok: false, errors: ['DEFAULT_API_ERROR'] });
  });
});

describe('addSearchResultAction', () => {
  test('adds a catalog row directly without calling importCandidate', async () => {
    const change: LibraryChangeDTO = { bookId: 'b-1', displayedShelf: 'to_read' as DisplayedShelf, undo: null };
    postBook.mockResolvedValue({ ok: true, data: change });

    const result = await addSearchResultAction({
      row: { workId: 'w-1' },
      choice: 'to_read',
    });

    expect(importCandidate).not.toHaveBeenCalled();
    expect(postBook).toHaveBeenCalledWith({ workId: 'w-1', choice: 'to_read' });
    expect(result).toEqual({ ok: true, data: change });
  });

  test('an external row is imported before it is added', async () => {
    importCandidate.mockResolvedValue({
      ok: true,
      data: { workId: 'w-imported', editionId: 'e-imported', created: true },
    });
    const change: LibraryChangeDTO = { bookId: 'b-9', displayedShelf: 'finished' as DisplayedShelf, undo: null };
    postBook.mockResolvedValue({ ok: true, data: change });

    const result = await addSearchResultAction({
      row: { external: { provider: 'open_library', externalId: 'OL8265063M' } },
      choice: 'read',
      finishedOn: '2026-10',
      readMoreThanOnce: true,
    });

    expect(importCandidate).toHaveBeenCalledWith({ provider: 'open_library', externalId: 'OL8265063M' });
    expect(postBook).toHaveBeenCalledWith({
      workId: 'w-imported',
      editionId: 'e-imported',
      choice: 'read',
      finishedOn: '2026-10',
      readMoreThanOnce: true,
    });
    expect(result).toEqual({ ok: true, data: change });
  });

  test('returns import errors without calling postBook when import fails', async () => {
    importCandidate.mockResolvedValue({
      ok: false,
      status: 503,
      errors: ['CATALOG_SOURCE_UNAVAILABLE'],
      details: [],
    });

    const result = await addSearchResultAction({
      row: { external: { provider: 'open_library', externalId: 'OL8265063M' } },
      choice: 'to_read',
    });

    expect(postBook).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: false, errors: ['CATALOG_SOURCE_UNAVAILABLE'] });
  });

  test('a 409 answers the existing bookId', async () => {
    postBook.mockResolvedValue({
      ok: false,
      status: 409,
      errors: ['BOOK_ALREADY_IN_LIBRARY'],
      details: [{ bookId: 'existing-book-42' }],
    });

    const result = await addSearchResultAction({
      row: { workId: 'w-1' },
      choice: 'to_read',
    });

    expect(result).toEqual({
      ok: false,
      errors: ['BOOK_ALREADY_IN_LIBRARY'],
      existingBookId: 'existing-book-42',
    });
  });
});

describe('addManualBookAction', () => {
  test('registers the manual book and then posts it to the library', async () => {
    addManualBook.mockResolvedValue({
      ok: true,
      data: { workId: 'w-manual', editionId: 'e-manual', created: true },
    });
    const change: LibraryChangeDTO = { bookId: 'b-manual', displayedShelf: 'finished' as DisplayedShelf, undo: null };
    postBook.mockResolvedValue({ ok: true, data: change });

    const result = await addManualBookAction({
      title: 'Cartas de Itabira',
      authors: ['Carlos Drummond de Andrade'],
      pageCount: 200,
      isbn: '9788535902778',
      choice: 'read',
      finishedOn: '2026-11-28',
      readMoreThanOnce: true,
    });

    expect(addManualBook).toHaveBeenCalledWith({
      title: 'Cartas de Itabira',
      authors: ['Carlos Drummond de Andrade'],
      pageCount: 200,
      isbn: '9788535902778',
    });
    expect(postBook).toHaveBeenCalledWith({
      workId: 'w-manual',
      editionId: 'e-manual',
      choice: 'read',
      finishedOn: '2026-11-28',
      readMoreThanOnce: true,
    });
    expect(result).toEqual({ ok: true, data: change });
  });

  test('a 409 answers the existing bookId for a manual book matching an existing work', async () => {
    addManualBook.mockResolvedValue({
      ok: true,
      data: { workId: 'w-existing', editionId: 'e-existing', created: false },
    });
    postBook.mockResolvedValue({
      ok: false,
      status: 409,
      errors: ['BOOK_ALREADY_IN_LIBRARY'],
      details: [{ bookId: 'b-existing-99' }],
    });

    const result = await addManualBookAction({
      title: 'Dom Casmurro',
      authors: ['Machado de Assis'],
      isbn: '9788535902778',
      choice: 'to_read',
    });

    expect(result).toEqual({
      ok: false,
      errors: ['BOOK_ALREADY_IN_LIBRARY'],
      existingBookId: 'b-existing-99',
    });
  });

  test('returns addManualBook errors without calling postBook', async () => {
    addManualBook.mockResolvedValue({
      ok: false,
      status: 400,
      errors: ['WORK_AUTHOR_REQUIRED'],
      details: [],
    });

    const result = await addManualBookAction({
      title: 'Sem Autor',
      authors: [],
      choice: 'to_read',
    });

    expect(postBook).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: false, errors: ['WORK_AUTHOR_REQUIRED'] });
  });
});
