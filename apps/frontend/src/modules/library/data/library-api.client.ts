import 'server-only';

import type {
  AddBookChoice,
  DisplayedShelf,
  LibraryBookCardDTO,
  LibraryBookCardReadingDTO,
  LibraryBooksDTO,
  LibraryChangeDTO,
  LibraryShelvesDTO,
  LibraryUndoValue,
  OwnedWorkDTO,
  ProgressValue,
  ReadingStatus,
  Shelf,
} from '@literaclubs/library';
import { authenticatedJson, type ApiResult } from '@/shared/api/authenticated-api.client';

export type AddBookRequest = {
  workId: string;
  editionId?: string;
  choice: AddBookChoice;
  startedOn?: string;
  finishedOn?: string;
  readMoreThanOnce?: boolean;
};

export type MoveBookToShelfRequest = {
  shelf: `${Shelf}`;
};

export type CreateReadingRequest =
  | {
      kind: 'start';
      startedOn: string;
      editionId?: string;
    }
  | {
      kind: 'read';
      finishedOn?: string;
    };

export type ChangeReadingStatusRequest = {
  status: `${ReadingStatus}`;
  finishedOn?: string;
};

export type UndoLibraryChangeRequest = {
  undo: LibraryUndoValue;
};

const DISPLAYED_SHELVES: readonly string[] = [
  'reading',
  'paused',
  'to_read',
  'wishlist',
  'finished',
  'abandoned',
] satisfies readonly `${DisplayedShelf}`[];

const SHELVES: readonly string[] = ['to_read', 'wishlist'] satisfies readonly `${Shelf}`[];

const READING_STATUSES: readonly string[] = [
  'reading',
  'paused',
  'abandoned',
  'finished',
] satisfies readonly `${ReadingStatus}`[];

export function fetchShelves(): Promise<ApiResult<LibraryShelvesDTO>> {
  return authenticatedJson('/library', undefined, isLibraryShelves);
}

export function fetchBooks(params?: {
  shelf?: `${DisplayedShelf}`;
  year?: number;
  page?: number;
}): Promise<ApiResult<LibraryBooksDTO>> {
  const query = new URLSearchParams();
  if (params?.shelf !== undefined) query.set('shelf', params.shelf);
  if (params?.year !== undefined) query.set('year', String(params.year));
  if (params?.page !== undefined) query.set('page', String(params.page));
  const suffix = query.toString();
  return authenticatedJson(suffix ? `/library/books?${suffix}` : '/library/books', undefined, isLibraryBooks);
}

export function postBook(body: AddBookRequest): Promise<ApiResult<LibraryChangeDTO>> {
  return authenticatedJson('/library/books', jsonRequest('POST', body), isLibraryChange);
}

export async function deleteBook(bookId: string): Promise<ApiResult<null>> {
  const result = await authenticatedJson(`/library/books/${encodeURIComponent(bookId)}`, { method: 'DELETE' }, isEmpty);
  return result.ok ? { ok: true, data: null } : result;
}

export function putBookShelf(bookId: string, body: MoveBookToShelfRequest): Promise<ApiResult<LibraryChangeDTO>> {
  return authenticatedJson(
    `/library/books/${encodeURIComponent(bookId)}/shelf`,
    jsonRequest('PUT', body),
    isLibraryChange,
  );
}

export function postBookReading(bookId: string, body: CreateReadingRequest): Promise<ApiResult<LibraryChangeDTO>> {
  return authenticatedJson(
    `/library/books/${encodeURIComponent(bookId)}/readings`,
    jsonRequest('POST', body),
    isLibraryChange,
  );
}

export function putReadingStatus(
  readingId: string,
  body: ChangeReadingStatusRequest,
): Promise<ApiResult<LibraryChangeDTO>> {
  return authenticatedJson(
    `/library/readings/${encodeURIComponent(readingId)}/status`,
    jsonRequest('PUT', body),
    isLibraryChange,
  );
}

export function postBookUndo(bookId: string, body: UndoLibraryChangeRequest): Promise<ApiResult<LibraryChangeDTO>> {
  return authenticatedJson(
    `/library/books/${encodeURIComponent(bookId)}/undo`,
    jsonRequest('POST', body),
    isLibraryChange,
  );
}

export async function fetchOwnership(workIds: string[]): Promise<ApiResult<OwnedWorkDTO[]>> {
  if (workIds.length === 0) {
    return { ok: true, data: [] };
  }
  return authenticatedJson(
    `/library/works/ownership?workIds=${encodeURIComponent(workIds.join(','))}`,
    undefined,
    isListOf(isOwnedWork),
  );
}

function jsonRequest(method: 'POST' | 'PUT', body: object): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  };
}

type Guard<T> = (value: unknown) => value is T;

function isEmpty(value: unknown): value is undefined {
  return value === undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isListOf<T>(isItem: Guard<T>): Guard<T[]> {
  return (value: unknown): value is T[] => Array.isArray(value) && value.every(isItem);
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number';
const isOptionalString = (value: unknown): value is string | undefined => value === undefined || isString(value);
const isOptionalNumber = (value: unknown): value is number | undefined => value === undefined || isNumber(value);
const isStringList = isListOf(isString);
const isNumberList = isListOf(isNumber);

function isDisplayedShelf(value: unknown): value is DisplayedShelf {
  return isString(value) && DISPLAYED_SHELVES.includes(value);
}

function isShelf(value: unknown): value is Shelf {
  return isString(value) && SHELVES.includes(value);
}

function isReadingStatus(value: unknown): value is ReadingStatus {
  return isString(value) && READING_STATUSES.includes(value);
}

function isProgressValue(value: unknown): value is ProgressValue {
  return isRecord(value) && (value.kind === 'page' || value.kind === 'percent') && typeof value.value === 'number';
}

function isLibraryBookCardReading(value: unknown): value is LibraryBookCardReadingDTO {
  return (
    isRecord(value) &&
    isString(value.readingId) &&
    typeof value.number === 'number' &&
    (value.progress === undefined || isProgressValue(value.progress)) &&
    isOptionalNumber(value.totalPages) &&
    isOptionalString(value.startedOn) &&
    isString(value.statusChangedAt)
  );
}

function isLibraryBookCard(value: unknown): value is LibraryBookCardDTO {
  return (
    isRecord(value) &&
    isString(value.bookId) &&
    isString(value.workId) &&
    isString(value.title) &&
    isStringList(value.authors) &&
    isOptionalString(value.coverUrl) &&
    isDisplayedShelf(value.displayedShelf) &&
    (value.reading === undefined || isLibraryBookCardReading(value.reading)) &&
    isOptionalString(value.finishedOn)
  );
}

function isShelfCounts(value: unknown): value is Record<DisplayedShelf, number> {
  return isRecord(value) && DISPLAYED_SHELVES.every((shelf) => typeof value[shelf] === 'number');
}

function isLibraryShelves(value: unknown): value is LibraryShelvesDTO {
  return (
    isRecord(value) &&
    isListOf(isLibraryBookCard)(value.reading) &&
    isListOf(isLibraryBookCard)(value.toReadSample) &&
    isListOf(isLibraryBookCard)(value.recentFinished) &&
    isShelfCounts(value.counts) &&
    typeof value.finishedThisYear === 'number' &&
    typeof value.year === 'number'
  );
}

function isLibraryBooks(value: unknown): value is LibraryBooksDTO {
  return (
    isRecord(value) &&
    isListOf(isLibraryBookCard)(value.items) &&
    isNumber(value.page) &&
    isNumber(value.pageSize) &&
    isNumber(value.total) &&
    isShelfCounts(value.counts) &&
    isNumberList(value.years) &&
    isOptionalNumber(value.finishedInYear)
  );
}

function isLibraryUndoValue(value: unknown): value is LibraryUndoValue {
  if (!isRecord(value)) return false;

  switch (value.kind) {
    case 'restore_reading':
      return (
        isString(value.readingId) &&
        isReadingStatus(value.status) &&
        (value.progress === null || isProgressValue(value.progress)) &&
        (value.finishedOn === null || isString(value.finishedOn))
      );
    case 'remove_reading':
      return isString(value.readingId) && (value.shelf === null || isShelf(value.shelf));
    case 'restore_shelf':
      return value.shelf === null || isShelf(value.shelf);
    default:
      return false;
  }
}

function isLibraryChange(value: unknown): value is LibraryChangeDTO {
  return (
    isRecord(value) &&
    isString(value.bookId) &&
    isDisplayedShelf(value.displayedShelf) &&
    (value.undo === null || isLibraryUndoValue(value.undo))
  );
}

function isOwnedWork(value: unknown): value is OwnedWorkDTO {
  return (
    isRecord(value) &&
    isString(value.workId) &&
    isString(value.bookId) &&
    isDisplayedShelf(value.displayedShelf) &&
    typeof value.hasFinishedReading === 'boolean'
  );
}
