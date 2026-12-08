import 'server-only';

import type {
  CatalogSearchDTO,
  CatalogSearchRowDTO,
  EditionFormat,
  EditionSummaryDTO,
  ExternalProvider,
  ExternalRef,
  ImportedBookDTO,
} from '@literaclubs/catalog';
import { authenticatedJson, type ApiResult } from '@/shared/api/authenticated-api.client';

export type ImportCandidateRequest = { provider: string; externalId: string };
export type AddManualBookRequest = { title: string; authors: string[]; pageCount?: number; isbn?: string };

const EXTERNAL_PROVIDERS: readonly string[] = ['open_library', 'brasil_api'] satisfies readonly `${ExternalProvider}`[];
const EDITION_FORMATS: readonly string[] = [
  'physical',
  'ebook',
  'audiobook',
  'comic',
  'manga',
  'graphic_novel',
  'other',
] satisfies readonly `${EditionFormat}`[];

export function searchCatalog(q: string): Promise<ApiResult<CatalogSearchDTO>> {
  return authenticatedJson(`/catalog/search?q=${encodeURIComponent(q)}`, undefined, isCatalogSearch);
}

export function importCandidate(body: ImportCandidateRequest): Promise<ApiResult<ImportedBookDTO>> {
  return authenticatedJson('/catalog/imports', jsonRequest('POST', body), isImportedBook);
}

export function importByIsbn(isbn: string): Promise<ApiResult<ImportedBookDTO>> {
  return authenticatedJson('/catalog/imports/isbn', jsonRequest('POST', { isbn }), isImportedBook);
}

export function addManualBook(body: AddManualBookRequest): Promise<ApiResult<ImportedBookDTO>> {
  return authenticatedJson('/catalog/books', jsonRequest('POST', body), isImportedBook);
}

export function fetchWorkEditions(workId: string): Promise<ApiResult<EditionSummaryDTO[]>> {
  return authenticatedJson(
    `/catalog/works/${encodeURIComponent(workId)}/editions`,
    undefined,
    isListOf(isEditionSummary),
  );
}

function jsonRequest(method: 'POST', body: object): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  };
}

type Guard<T> = (value: unknown) => value is T;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isListOf<T>(isItem: Guard<T>): Guard<T[]> {
  return (value: unknown): value is T[] => Array.isArray(value) && value.every(isItem);
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isOptionalString = (value: unknown): value is string | undefined => value === undefined || isString(value);
const isOptionalNumber = (value: unknown): value is number | undefined =>
  value === undefined || typeof value === 'number';
const isStringList = isListOf(isString);

function isExternalProvider(value: unknown): value is ExternalProvider {
  return isString(value) && EXTERNAL_PROVIDERS.includes(value);
}

function isExternalRef(value: unknown): value is ExternalRef {
  return isRecord(value) && isExternalProvider(value.provider) && isString(value.externalId);
}

function isCatalogSearchRow(value: unknown): value is CatalogSearchRowDTO {
  return (
    isRecord(value) &&
    (value.origin === 'catalog' || value.origin === 'external') &&
    isOptionalString(value.workId) &&
    (value.external === undefined || isExternalRef(value.external)) &&
    isString(value.title) &&
    isStringList(value.authors) &&
    isOptionalNumber(value.year) &&
    isOptionalString(value.coverUrl) &&
    isOptionalNumber(value.pageCount) &&
    typeof value.unreviewed === 'boolean'
  );
}

function isCatalogSearch(value: unknown): value is CatalogSearchDTO {
  return isRecord(value) && isListOf(isCatalogSearchRow)(value.rows) && typeof value.externalUnavailable === 'boolean';
}

function isImportedBook(value: unknown): value is ImportedBookDTO {
  return isRecord(value) && isString(value.workId) && isString(value.editionId) && typeof value.created === 'boolean';
}

function isEditionFormat(value: unknown): value is EditionFormat {
  return isString(value) && EDITION_FORMATS.includes(value);
}

function isEditionSummary(value: unknown): value is EditionSummaryDTO {
  return (
    isRecord(value) &&
    isString(value.editionId) &&
    isString(value.workId) &&
    isString(value.title) &&
    isOptionalString(value.subtitle) &&
    isOptionalString(value.isbn13) &&
    isOptionalString(value.publisherName) &&
    isOptionalNumber(value.pageCount) &&
    isEditionFormat(value.format) &&
    isOptionalString(value.language) &&
    isOptionalString(value.publishedOn) &&
    isOptionalString(value.coverUrl) &&
    typeof value.isDefault === 'boolean' &&
    typeof value.unreviewed === 'boolean'
  );
}
