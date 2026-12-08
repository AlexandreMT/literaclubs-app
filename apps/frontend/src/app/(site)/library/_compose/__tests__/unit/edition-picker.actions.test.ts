import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { EditionFormat, EditionSummaryDTO, ImportedBookDTO } from '@literaclubs/catalog';
import type { ApiResult } from '@/shared/api/authenticated-api.client';

const { fetchWorkEditions, importByIsbn } = vi.hoisted(() => ({
  fetchWorkEditions: vi.fn<(workId: string) => Promise<ApiResult<EditionSummaryDTO[]>>>(),
  importByIsbn: vi.fn<(isbn: string) => Promise<ApiResult<ImportedBookDTO>>>(),
}));

vi.mock('@/modules/catalog/data/catalog-api.client', () => ({
  fetchWorkEditions,
  importByIsbn,
}));

import { importEditionAction, listEditionsAction } from '../../edition-picker.actions';

const WORK_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_WORK_ID = '99999999-9999-4999-8999-999999999999';

const editionA: EditionSummaryDTO = {
  editionId: 'e-1',
  workId: WORK_ID,
  title: 'Dom Casmurro',
  isbn13: '9788535902778',
  publisherName: 'Record',
  pageCount: 256,
  format: 'physical' as EditionFormat,
  publishedOn: '2021',
  isDefault: true,
  unreviewed: false,
};

const editionB: EditionSummaryDTO = {
  editionId: 'e-2',
  workId: WORK_ID,
  title: 'Dom Casmurro',
  isbn13: '9788535911121',
  publisherName: 'Penguin-Companhia',
  pageCount: 320,
  format: 'physical' as EditionFormat,
  publishedOn: '2016',
  isDefault: false,
  unreviewed: false,
};

beforeEach(() => {
  fetchWorkEditions.mockReset();
  importByIsbn.mockReset();
});

describe('listEditionsAction', () => {
  test('loads work editions and wraps success in ActionResult', async () => {
    fetchWorkEditions.mockResolvedValue({ ok: true, data: [editionA, editionB] });

    expect(await listEditionsAction(WORK_ID)).toEqual({ ok: true, data: [editionA, editionB] });
    expect(fetchWorkEditions).toHaveBeenCalledWith(WORK_ID);
  });

  test('propagates API errors on failure', async () => {
    fetchWorkEditions.mockResolvedValue({
      ok: false,
      status: 404,
      errors: ['WORK_NOT_FOUND'],
      details: [],
    });

    expect(await listEditionsAction(WORK_ID)).toEqual({
      ok: false,
      errors: ['WORK_NOT_FOUND'],
    });
  });
});

describe('importEditionAction', () => {
  test('imports by ISBN, verifies workId matches, and returns the matching edition from fetchWorkEditions', async () => {
    importByIsbn.mockResolvedValue({
      ok: true,
      data: { workId: WORK_ID, editionId: 'e-2', created: true },
    });
    fetchWorkEditions.mockResolvedValue({ ok: true, data: [editionA, editionB] });

    const result = await importEditionAction(' 978-85-359-1112-1 ', WORK_ID);

    expect(importByIsbn).toHaveBeenCalledWith('978-85-359-1112-1');
    expect(fetchWorkEditions).toHaveBeenCalledWith(WORK_ID);
    expect(result).toEqual({ ok: true, data: editionB });
  });

  test('fails with EDITION_NOT_OF_WORK without calling fetchWorkEditions when workId differs', async () => {
    importByIsbn.mockResolvedValue({
      ok: true,
      data: { workId: OTHER_WORK_ID, editionId: 'e-other', created: false },
    });

    const result = await importEditionAction('9788501012074', WORK_ID);

    expect(result).toEqual({ ok: false, errors: ['EDITION_NOT_OF_WORK'] });
    expect(fetchWorkEditions).not.toHaveBeenCalled();
  });

  test('propagates importByIsbn and fetchWorkEditions failures and guards missing edition', async () => {
    importByIsbn.mockResolvedValueOnce({
      ok: false,
      status: 404,
      errors: ['ISBN_NOT_FOUND'],
      details: [],
    });
    expect(await importEditionAction('9788501012074', WORK_ID)).toEqual({
      ok: false,
      errors: ['ISBN_NOT_FOUND'],
    });
    expect(fetchWorkEditions).not.toHaveBeenCalled();

    importByIsbn.mockResolvedValueOnce({
      ok: true,
      data: { workId: WORK_ID, editionId: 'e-missing', created: true },
    });
    fetchWorkEditions.mockResolvedValueOnce({ ok: true, data: [editionA] });
    expect(await importEditionAction('9788501012074', WORK_ID)).toEqual({
      ok: false,
      errors: ['DEFAULT_API_ERROR'],
    });
  });
});
