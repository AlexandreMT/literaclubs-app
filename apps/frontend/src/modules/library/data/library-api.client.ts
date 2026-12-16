import 'server-only';

import type {
  AddBookChoice,
  BookPageDTO,
  BookPageQuoteDTO,
  BookPageReadingDTO,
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
  ShelfStatusDTO,
  Visibility,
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
    }
  | {
      kind: 'past';
      startedOn?: string;
      finishedOn?: string;
    };

export type ChangeReadingStatusRequest = {
  status: `${ReadingStatus}`;
  finishedOn?: string;
};

export type UpdateReadingRequest = {
  editionId?: string | null;
  totalPages?: number | null;
  startedOn?: string | null;
  finishedOn?: string | null;
  progress?: ProgressValue | null;
};

export type UpdateReadingNotesRequest = {
  notes: string | null;
};

export type RateReadingRequest = {
  rating: number | null;
  visibility: `${Visibility}`;
};

export type SaveQuoteRequest = {
  readingId?: string;
  text: string;
  page: number;
  visibility: `${Visibility}`;
};

export type UpdateQuoteRequest = {
  text?: string;
  page?: number;
  visibility?: `${Visibility}`;
};

export type SavedQuoteDTO = {
  quoteId: string;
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

const VISIBILITIES: readonly string[] = ['private', 'public'] satisfies readonly `${Visibility}`[];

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

export function fetchBookPage(bookId: string, readingNumber?: number): Promise<ApiResult<BookPageDTO>> {
  const base = `/library/books/${encodeURIComponent(bookId)}`;
  const path = readingNumber !== undefined ? `${base}?reading=${encodeURIComponent(String(readingNumber))}` : base;
  return authenticatedJson(path, undefined, isBookPage);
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

export function putReadingProgress(readingId: string, body: ProgressValue): Promise<ApiResult<LibraryChangeDTO>> {
  return authenticatedJson(
    `/library/readings/${encodeURIComponent(readingId)}/progress`,
    jsonRequest('PUT', body),
    isLibraryChange,
  );
}

export function patchReading(readingId: string, body: UpdateReadingRequest): Promise<ApiResult<LibraryChangeDTO>> {
  return authenticatedJson(
    `/library/readings/${encodeURIComponent(readingId)}`,
    jsonRequest('PATCH', body),
    isLibraryChange,
  );
}

export async function putReadingNotes(readingId: string, body: UpdateReadingNotesRequest): Promise<ApiResult<null>> {
  const result = await authenticatedJson(
    `/library/readings/${encodeURIComponent(readingId)}/notes`,
    jsonRequest('PUT', body),
    isEmpty,
  );
  return result.ok ? { ok: true, data: null } : result;
}

export function deleteReading(readingId: string): Promise<ApiResult<LibraryChangeDTO>> {
  return authenticatedJson(`/library/readings/${encodeURIComponent(readingId)}`, { method: 'DELETE' }, isLibraryChange);
}

export async function putReadingRating(readingId: string, body: RateReadingRequest): Promise<ApiResult<null>> {
  const result = await authenticatedJson(
    `/library/readings/${encodeURIComponent(readingId)}/rating`,
    jsonRequest('PUT', body),
    isEmpty,
  );
  return result.ok ? { ok: true, data: null } : result;
}

export function postBookQuote(bookId: string, body: SaveQuoteRequest): Promise<ApiResult<SavedQuoteDTO>> {
  return authenticatedJson(
    `/library/books/${encodeURIComponent(bookId)}/quotes`,
    jsonRequest('POST', body),
    isSavedQuote,
  );
}

export async function patchQuote(quoteId: string, body: UpdateQuoteRequest): Promise<ApiResult<null>> {
  const result = await authenticatedJson(
    `/library/quotes/${encodeURIComponent(quoteId)}`,
    jsonRequest('PATCH', body),
    isEmpty,
  );
  return result.ok ? { ok: true, data: null } : result;
}

export async function deleteQuote(quoteId: string): Promise<ApiResult<null>> {
  const result = await authenticatedJson(
    `/library/quotes/${encodeURIComponent(quoteId)}`,
    { method: 'DELETE' },
    isEmpty,
  );
  return result.ok ? { ok: true, data: null } : result;
}

export async function postRestoreQuote(quoteId: string): Promise<ApiResult<null>> {
  const result = await authenticatedJson(
    `/library/quotes/${encodeURIComponent(quoteId)}/restore`,
    { method: 'POST' },
    isEmpty,
  );
  return result.ok ? { ok: true, data: null } : result;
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

/** The signed-in person's shelf status of a catalog work, or `null` when the work is not in their library (204). */
export async function fetchShelfStatus(workId: string): Promise<ApiResult<ShelfStatusDTO | null>> {
  const result = await authenticatedJson(
    `/library/works/${encodeURIComponent(workId)}/shelf-status`,
    undefined,
    isShelfStatusOrEmpty,
  );
  return result.ok ? { ok: true, data: result.data ?? null } : result;
}

function jsonRequest(method: 'POST' | 'PUT' | 'PATCH', body: object): RequestInit {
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
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';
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

function isVisibility(value: unknown): value is Visibility {
  return isString(value) && VISIBILITIES.includes(value);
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
    isOptionalString(value.openReadingId) &&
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

function isWorkSummaryDefaultEdition(value: unknown): value is NonNullable<BookPageDTO['work']['defaultEdition']> {
  return (
    isRecord(value) &&
    isString(value.editionId) &&
    isOptionalString(value.coverUrl) &&
    isOptionalNumber(value.pageCount) &&
    isOptionalNumber(value.publishedYear)
  );
}

function isWorkSummary(value: unknown): value is BookPageDTO['work'] {
  return (
    isRecord(value) &&
    isString(value.workId) &&
    isString(value.title) &&
    isStringList(value.authors) &&
    isBoolean(value.unreviewed) &&
    (value.defaultEdition === null || isWorkSummaryDefaultEdition(value.defaultEdition))
  );
}

function isBookPageReading(value: unknown): value is BookPageReadingDTO {
  return (
    isRecord(value) &&
    isString(value.readingId) &&
    isNumber(value.number) &&
    isReadingStatus(value.status) &&
    isOptionalString(value.editionId) &&
    isOptionalNumber(value.totalPages) &&
    isOptionalString(value.startedOn) &&
    isOptionalString(value.finishedOn) &&
    (value.progress === undefined || isProgressValue(value.progress)) &&
    isOptionalNumber(value.rating) &&
    isVisibility(value.ratingVisibility) &&
    isOptionalString(value.clubId) &&
    isOptionalString(value.clubReadingId) &&
    isBoolean(value.isUndated)
  );
}

function isBookPageSelectedReading(value: unknown): value is NonNullable<BookPageDTO['selected']> {
  return isBookPageReading(value) && isOptionalString((value as Record<string, unknown>).notes);
}

function isBookPageQuote(value: unknown): value is BookPageQuoteDTO {
  return (
    isRecord(value) &&
    isString(value.quoteId) &&
    isOptionalString(value.readingId) &&
    isOptionalNumber(value.readingNumber) &&
    isString(value.text) &&
    isNumber(value.page) &&
    isVisibility(value.visibility) &&
    isString(value.createdAt)
  );
}

function isBookPage(value: unknown): value is BookPageDTO {
  return (
    isRecord(value) &&
    isString(value.bookId) &&
    isWorkSummary(value.work) &&
    isDisplayedShelf(value.displayedShelf) &&
    isOptionalString(value.preferredEditionId) &&
    isNumber(value.rereadCount) &&
    isListOf(isBookPageReading)(value.readings) &&
    (value.selected === null || isBookPageSelectedReading(value.selected)) &&
    isListOf(isBookPageQuote)(value.quotes)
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

function isSavedQuote(value: unknown): value is SavedQuoteDTO {
  return isRecord(value) && isString(value.quoteId);
}

function isShelfStatusOrEmpty(value: unknown): value is ShelfStatusDTO | undefined {
  return (
    value === undefined ||
    (isRecord(value) &&
      isString(value.bookId) &&
      isDisplayedShelf(value.displayedShelf) &&
      (value.reading === null ||
        (isRecord(value.reading) &&
          isReadingStatus(value.reading.status) &&
          (value.reading.progressPercent === null || isNumber(value.reading.progressPercent)) &&
          isString(value.reading.updatedAt))))
  );
}
