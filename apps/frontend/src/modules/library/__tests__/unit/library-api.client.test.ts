import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { DisplayedShelf, LibraryErrors, ReadingStatus, Shelf, Visibility } from '@literaclubs/library';
import ptBR from '../../../../../messages/pt-BR.json';
import {
  deleteBook,
  deleteQuote,
  deleteReading,
  fetchBookPage,
  fetchBooks,
  fetchOwnership,
  fetchShelfStatus,
  fetchShelves,
  patchQuote,
  patchReading,
  postBook,
  postBookQuote,
  postBookReading,
  postBookUndo,
  postRestoreQuote,
  putBookShelf,
  putReadingNotes,
  putReadingProgress,
  putReadingRating,
  putReadingStatus,
} from '../../data/library-api.client';
import {
  changeStatusAction,
  deleteQuoteAction,
  deleteReadingAction,
  markReadAction,
  moveToShelfAction,
  rateReadingAction,
  recordPastReadingAction,
  removeBookAction,
  restoreQuoteAction,
  saveQuoteAction,
  startReadingAction,
  undoAction,
  updateQuoteAction,
  updateReadingAction,
  updateReadingNotesAction,
  updateReadingProgressAction,
} from '../../data/library.actions';

vi.mock('@/shared/session/session', () => ({ getSessionToken: async (): Promise<string> => 'session-token' }));

const API_URL = 'http://api.test/api/v1';
const fetchMock = vi.fn<typeof fetch>();

function respond(status: number, body: unknown): void {
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

function respondEmpty(status: number): void {
  fetchMock.mockResolvedValue(new Response(null, { status }));
}

function lastRequest(): { url: string; init: RequestInit } {
  const [url, init] = fetchMock.mock.lastCall ?? [];
  return { url: String(url), init: init ?? {} };
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
  vi.stubEnv('API_URL', API_URL);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('fetchShelves', () => {
  test('calls GET /library and returns valid shelves data', async () => {
    const shelves = {
      reading: [
        {
          bookId: 'b-1',
          workId: 'w-1',
          title: 'Dom Casmurro',
          authors: ['Machado de Assis'],
          coverUrl: 'https://covers.example/dom.jpg',
          displayedShelf: 'reading' as const,
          reading: {
            readingId: 'r-1',
            number: 1,
            progress: { kind: 'page' as const, value: 112 },
            totalPages: 256,
            startedOn: '2026-11-15',
            statusChangedAt: '2026-11-15T12:00:00.000Z',
          },
        },
      ],
      toReadSample: [],
      recentFinished: [
        {
          bookId: 'b-2',
          workId: 'w-2',
          title: 'A Hora da Estrela',
          authors: ['Clarice Lispector'],
          displayedShelf: 'finished' as const,
          finishedOn: '2026-09-12',
        },
      ],
      counts: {
        reading: 1,
        paused: 0,
        to_read: 0,
        wishlist: 0,
        finished: 1,
        abandoned: 0,
      },
      finishedThisYear: 1,
      year: 2026,
    };
    respond(200, shelves);

    expect(await fetchShelves()).toEqual({ ok: true, data: shelves });

    const { url, init } = lastRequest();
    expect(url).toBe(`${API_URL}/library`);
    expect(init.method).toBeUndefined();
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer session-token');
  });

  test('maps an invalid shelves body to DEFAULT_API_ERROR', async () => {
    respond(200, {
      reading: [],
      toReadSample: [],
      recentFinished: [],
      counts: { reading: 0 },
      finishedThisYear: 0,
      year: 2026,
    });

    expect(await fetchShelves()).toEqual({
      ok: false,
      status: 200,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });
  });
});

describe('fetchBooks', () => {
  const sampleBooks = {
    items: [
      {
        bookId: 'b-1',
        workId: 'w-1',
        title: 'Cem Anos de Solidão',
        authors: ['Gabriel García Márquez'],
        coverUrl: 'https://covers.example/cem-anos.jpg',
        displayedShelf: 'paused' as const,
        reading: {
          readingId: 'r-1',
          number: 1,
          progress: { kind: 'page' as const, value: 112 },
          totalPages: 448,
          startedOn: '2026-10-01',
          statusChangedAt: '2026-11-12T12:00:00.000Z',
        },
      },
    ],
    page: 2,
    pageSize: 24,
    total: 25,
    counts: {
      reading: 1,
      paused: 1,
      to_read: 20,
      wishlist: 2,
      finished: 1,
      abandoned: 0,
    },
    years: [2026, 2025],
    finishedInYear: 1,
  };

  test('calls GET /library/books without query params when none are provided', async () => {
    respond(200, sampleBooks);

    expect(await fetchBooks()).toEqual({ ok: true, data: sampleBooks });

    const { url, init } = lastRequest();
    expect(url).toBe(`${API_URL}/library/books`);
    expect(init.method).toBeUndefined();
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer session-token');
  });

  test('encodes shelf, year, and page query parameters when defined', async () => {
    respond(200, sampleBooks);

    await fetchBooks({ shelf: DisplayedShelf.PAUSED, year: 2026, page: 2 });

    expect(lastRequest().url).toBe(`${API_URL}/library/books?shelf=paused&year=2026&page=2`);
  });

  test('maps invalid books payload to DEFAULT_API_ERROR and preserves backend error codes', async () => {
    respond(200, {
      ...sampleBooks,
      years: ['2026'],
    });

    expect(await fetchBooks()).toEqual({
      ok: false,
      status: 200,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });

    respond(400, { message: ['SHELF_INVALID'] });

    expect(await fetchBooks({ shelf: 'bogus' as DisplayedShelf })).toEqual({
      ok: false,
      status: 400,
      errors: ['SHELF_INVALID'],
      details: [],
    });
  });

  test('accepts optional string openReadingId on cards and rejects non-string openReadingId', async () => {
    const withOpenReading = {
      ...sampleBooks,
      items: [
        {
          ...sampleBooks.items[0],
          openReadingId: 'r-open',
        },
      ],
    };
    respond(200, withOpenReading);

    expect(await fetchBooks({ year: 2026 })).toEqual({ ok: true, data: withOpenReading });

    for (const badOpenReadingId of [123, null, {}]) {
      respond(200, {
        ...sampleBooks,
        items: [
          {
            ...sampleBooks.items[0],
            openReadingId: badOpenReadingId,
          },
        ],
      });

      expect(await fetchBooks()).toEqual({
        ok: false,
        status: 200,
        errors: ['DEFAULT_API_ERROR'],
        details: [],
      });
    }
  });
});

describe('postBook', () => {
  test('posts a book choice and returns the library change', async () => {
    const change = {
      bookId: 'b-1',
      displayedShelf: 'reading' as const,
      undo: { kind: 'remove_reading' as const, readingId: 'r-1', shelf: null },
    };
    respond(201, change);

    const body = {
      workId: 'w-1',
      editionId: 'e-1',
      choice: 'reading' as const,
      startedOn: '2026-12-01',
    };
    expect(await postBook(body)).toEqual({ ok: true, data: change });

    const { url, init } = lastRequest();
    expect(url).toBe(`${API_URL}/library/books`);
    expect(init.method).toBe('POST');
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
    expect(JSON.parse(String(init.body))).toEqual(body);
  });

  test('preserves conflict details when the book is already in library', async () => {
    respond(409, { message: ['BOOK_ALREADY_IN_LIBRARY'], details: [{ bookId: 'b-9' }] });

    expect(await postBook({ workId: 'w-1', choice: 'to_read' })).toEqual({
      ok: false,
      status: 409,
      errors: ['BOOK_ALREADY_IN_LIBRARY'],
      details: [{ bookId: 'b-9' }],
    });
  });

  test('maps an invalid change body to DEFAULT_API_ERROR', async () => {
    respond(201, {
      bookId: 'b-1',
      displayedShelf: 'reading',
      undo: { kind: 'unknown_undo' },
    });

    expect(await postBook({ workId: 'w-1', choice: 'reading' })).toEqual({
      ok: false,
      status: 201,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });
  });
});

describe('deleteBook', () => {
  test('calls DELETE /library/books/:bookId and returns null on 204', async () => {
    respondEmpty(204);

    expect(await deleteBook('book/1 2')).toEqual({ ok: true, data: null });

    const { url, init } = lastRequest();
    expect(url).toBe(`${API_URL}/library/books/book%2F1%202`);
    expect(init.method).toBe('DELETE');
  });

  test('fails with DEFAULT_API_ERROR when a 204/200 unexpectedly returns JSON', async () => {
    respond(200, { deleted: true });

    expect(await deleteBook('book-1')).toEqual({
      ok: false,
      status: 200,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });
  });

  test('preserves backend error codes on failure', async () => {
    respond(404, { message: ['BOOK_NOT_FOUND'] });

    expect(await deleteBook('book-1')).toEqual({
      ok: false,
      status: 404,
      errors: ['BOOK_NOT_FOUND'],
      details: [],
    });
  });
});

describe('fetchShelfStatus', () => {
  test('answers null on 204 and the status otherwise', async () => {
    respondEmpty(204);
    expect(await fetchShelfStatus('w1')).toEqual({ ok: true, data: null });
    expect(lastRequest().url).toBe(`${API_URL}/library/works/w1/shelf-status`);

    const body = { bookId: 'b1', displayedShelf: 'reading', reading: null };
    respond(200, body);
    expect(await fetchShelfStatus('w1')).toEqual({ ok: true, data: body });
  });
});

describe('fetchOwnership', () => {
  test('returns empty list without calling fetch when workIds is empty', async () => {
    expect(await fetchOwnership([])).toEqual({ ok: true, data: [] });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('encodes workIds in the query string and returns owned works', async () => {
    const owned = [
      {
        workId: 'w-1',
        bookId: 'b-1',
        displayedShelf: 'reading' as const,
        hasFinishedReading: false,
      },
    ];
    respond(200, owned);

    expect(await fetchOwnership(['w-1', 'w-2'])).toEqual({ ok: true, data: owned });

    const { url, init } = lastRequest();
    expect(url).toBe(`${API_URL}/library/works/ownership?workIds=w-1%2Cw-2`);
    expect(init.method).toBeUndefined();
  });

  test('maps an invalid ownership body to DEFAULT_API_ERROR', async () => {
    respond(200, [{ workId: 'w-1', bookId: 'b-1', displayedShelf: 'reading', hasFinishedReading: 'no' }]);

    expect(await fetchOwnership(['w-1'])).toEqual({
      ok: false,
      status: 200,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });
  });
});

describe('removeBookAction', () => {
  test('returns ActionResult ok null when deleteBook succeeds', async () => {
    respondEmpty(204);

    expect(await removeBookAction('book-1')).toEqual({ ok: true, data: null });
  });

  test('returns ActionResult errors when deleteBook fails', async () => {
    respond(404, { message: ['BOOK_NOT_FOUND'] });

    expect(await removeBookAction('book-1')).toEqual({ ok: false, errors: ['BOOK_NOT_FOUND'] });
  });
});

describe('putBookShelf and moveToShelfAction', () => {
  test('calls PUT /library/books/:bookId/shelf and returns LibraryChangeDTO', async () => {
    const change = {
      bookId: 'book-1',
      displayedShelf: DisplayedShelf.WISHLIST,
      undo: { kind: 'restore_shelf' as const, shelf: Shelf.TO_READ },
    };
    respond(200, change);

    expect(await putBookShelf('book/1', { shelf: Shelf.WISHLIST })).toEqual({ ok: true, data: change });

    const { url, init } = lastRequest();
    expect(url).toBe(`${API_URL}/library/books/book%2F1/shelf`);
    expect(init.method).toBe('PUT');
    expect(JSON.parse(String(init.body))).toEqual({ shelf: 'wishlist' });
  });

  test('maps invalid shelf response to DEFAULT_API_ERROR and preserves conflict errors', async () => {
    respond(200, { bookId: 'book-1', displayedShelf: 'bogus', undo: null });
    expect(await putBookShelf('book-1', { shelf: Shelf.TO_READ })).toEqual({
      ok: false,
      status: 200,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });

    respond(409, { message: ['SHELF_WITH_OPEN_READING'] });
    expect(await moveToShelfAction('book-1', 'to_read')).toEqual({
      ok: false,
      errors: ['SHELF_WITH_OPEN_READING'],
    });
  });

  test('moveToShelfAction returns ActionResult ok on success', async () => {
    const change = {
      bookId: 'book-1',
      displayedShelf: DisplayedShelf.TO_READ,
      undo: { kind: 'restore_shelf' as const, shelf: Shelf.WISHLIST },
    };
    respond(200, change);

    expect(await moveToShelfAction('book-1', 'to_read')).toEqual({ ok: true, data: change });
  });
});

describe('postBookReading, startReadingAction, and markReadAction', () => {
  test('calls POST /library/books/:bookId/readings for start and read kinds', async () => {
    const startChange = {
      bookId: 'book-1',
      displayedShelf: DisplayedShelf.READING,
      undo: { kind: 'remove_reading' as const, readingId: 'r-1', shelf: Shelf.TO_READ },
    };
    respond(201, startChange);

    expect(await postBookReading('book/1', { kind: 'start', startedOn: '2026-12-07' })).toEqual({
      ok: true,
      data: startChange,
    });
    expect(lastRequest().url).toBe(`${API_URL}/library/books/book%2F1/readings`);
    expect(lastRequest().init.method).toBe('POST');
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ kind: 'start', startedOn: '2026-12-07' });

    const readChange = {
      bookId: 'book-1',
      displayedShelf: DisplayedShelf.FINISHED,
      undo: { kind: 'remove_reading' as const, readingId: 'r-2', shelf: null },
    };
    respond(201, readChange);

    expect(await markReadAction('book-1', { finishedOn: '2026-12-07' })).toEqual({ ok: true, data: readChange });
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ kind: 'read', finishedOn: '2026-12-07' });
  });

  test('startReadingAction forwards body and maps error codes', async () => {
    respond(409, { message: ['OPEN_READING_EXISTS'] });

    expect(await startReadingAction('book-1', { startedOn: '2026-12-07' })).toEqual({
      ok: false,
      errors: ['OPEN_READING_EXISTS'],
    });
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ kind: 'start', startedOn: '2026-12-07' });
  });
});

describe('putReadingStatus and changeStatusAction', () => {
  test('calls PUT /library/readings/:readingId/status and returns ActionResult', async () => {
    const change = {
      bookId: 'book-1',
      displayedShelf: DisplayedShelf.PAUSED,
      undo: {
        kind: 'restore_reading' as const,
        readingId: 'r/1',
        status: ReadingStatus.READING,
        progress: { kind: 'page' as const, value: 40 },
        finishedOn: null,
      },
    };
    respond(200, change);

    expect(await putReadingStatus('r/1', { status: ReadingStatus.PAUSED })).toEqual({ ok: true, data: change });
    expect(lastRequest().url).toBe(`${API_URL}/library/readings/r%2F1/status`);
    expect(lastRequest().init.method).toBe('PUT');
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ status: 'paused' });

    respond(400, { message: ['READING_FINISH_DATE_REQUIRED'] });
    expect(await changeStatusAction('r-1', { status: 'finished' })).toEqual({
      ok: false,
      errors: ['READING_FINISH_DATE_REQUIRED'],
    });
  });
});

describe('postBookUndo and undoAction', () => {
  test('calls POST /library/books/:bookId/undo and returns ActionResult', async () => {
    const undo = { kind: 'restore_shelf' as const, shelf: Shelf.TO_READ };
    const change = {
      bookId: 'book-1',
      displayedShelf: DisplayedShelf.TO_READ,
      undo: null,
    };
    respond(200, change);

    expect(await postBookUndo('book/1', { undo })).toEqual({ ok: true, data: change });
    expect(lastRequest().url).toBe(`${API_URL}/library/books/book%2F1/undo`);
    expect(lastRequest().init.method).toBe('POST');
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ undo });

    respond(200, change);
    expect(await undoAction('book-1', undo)).toEqual({ ok: true, data: change });

    respond(400, { message: ['UNDO_INVALID'] });
    expect(await undoAction('book-1', undo)).toEqual({ ok: false, errors: ['UNDO_INVALID'] });
  });
});

describe('fetchBookPage', () => {
  const sampleBookPage = {
    bookId: 'book-1',
    work: {
      workId: 'work-1',
      title: 'Dom Casmurro',
      authors: ['Machado de Assis'],
      unreviewed: false,
      defaultEdition: { editionId: 'ed-1', pageCount: 256, publishedYear: 2019 },
    },
    displayedShelf: DisplayedShelf.FINISHED,
    preferredEditionId: 'ed-1',
    rereadCount: 1,
    readings: [
      {
        readingId: 'r-1',
        number: 1,
        status: ReadingStatus.FINISHED,
        startedOn: '2009-03',
        finishedOn: '2009-04',
        rating: 3,
        ratingVisibility: Visibility.PRIVATE,
        isUndated: false,
      },
    ],
    selected: {
      readingId: 'r-1',
      number: 1,
      status: ReadingStatus.FINISHED,
      startedOn: '2009-03',
      finishedOn: '2009-04',
      rating: 3,
      ratingVisibility: Visibility.PRIVATE,
      isUndated: false,
      notes: 'Notas da leitura',
    },
    quotes: [
      {
        quoteId: 'q-1',
        readingId: 'r-1',
        readingNumber: 1,
        text: 'Uma noite destas...',
        page: 9,
        visibility: Visibility.PUBLIC,
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ],
  };

  test('calls GET /library/books/:bookId with optional ?reading=N and validates payload', async () => {
    respond(200, sampleBookPage);
    expect(await fetchBookPage('book/1')).toEqual({ ok: true, data: sampleBookPage });
    expect(lastRequest().url).toBe(`${API_URL}/library/books/book%2F1`);

    respond(200, sampleBookPage);
    expect(await fetchBookPage('book-1', 2)).toEqual({ ok: true, data: sampleBookPage });
    expect(lastRequest().url).toBe(`${API_URL}/library/books/book-1?reading=2`);

    respond(200, { ...sampleBookPage, readings: [{ readingId: 'r-1' }] });
    expect(await fetchBookPage('book-1')).toEqual({
      ok: false,
      status: 200,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });
  });
});

describe('book page reading commands and actions', () => {
  test('putReadingProgress and updateReadingProgressAction call PUT /library/readings/:id/progress', async () => {
    const change = { bookId: 'book-1', displayedShelf: DisplayedShelf.READING, undo: null };
    respond(200, change);

    expect(await putReadingProgress('r/1', { kind: 'page', value: 206 })).toEqual({ ok: true, data: change });
    expect(lastRequest().url).toBe(`${API_URL}/library/readings/r%2F1/progress`);
    expect(lastRequest().init.method).toBe('PUT');
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ kind: 'page', value: 206 });

    respond(400, { message: ['PROGRESS_PAGE_OVER_TOTAL'] });
    expect(await updateReadingProgressAction('r-1', { kind: 'page', value: 999 })).toEqual({
      ok: false,
      errors: ['PROGRESS_PAGE_OVER_TOTAL'],
    });
  });

  test('patchReading and updateReadingAction call PATCH /library/readings/:id', async () => {
    const change = { bookId: 'book-1', displayedShelf: DisplayedShelf.READING, undo: null };
    respond(200, change);

    expect(await patchReading('r/1', { totalPages: 448, startedOn: '2026-11-12' })).toEqual({
      ok: true,
      data: change,
    });
    expect(lastRequest().url).toBe(`${API_URL}/library/readings/r%2F1`);
    expect(lastRequest().init.method).toBe('PATCH');
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ totalPages: 448, startedOn: '2026-11-12' });

    respond(200, change);
    expect(await updateReadingAction('r-1', { editionId: null })).toEqual({ ok: true, data: change });
  });

  test('putReadingNotes and updateReadingNotesAction call PUT /library/readings/:id/notes expecting 204', async () => {
    respondEmpty(204);

    expect(await putReadingNotes('r/1', { notes: 'Notas' })).toEqual({ ok: true, data: null });
    expect(lastRequest().url).toBe(`${API_URL}/library/readings/r%2F1/notes`);
    expect(lastRequest().init.method).toBe('PUT');
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ notes: 'Notas' });

    respondEmpty(204);
    expect(await updateReadingNotesAction('r-1', null)).toEqual({ ok: true, data: null });
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ notes: null });
  });

  test('deleteReading and deleteReadingAction call DELETE /library/readings/:id expecting LibraryChangeDTO', async () => {
    const change = { bookId: 'book-1', displayedShelf: DisplayedShelf.TO_READ, undo: null };
    respond(200, change);

    expect(await deleteReading('r/1')).toEqual({ ok: true, data: change });
    expect(lastRequest().url).toBe(`${API_URL}/library/readings/r%2F1`);
    expect(lastRequest().init.method).toBe('DELETE');

    respond(404, { message: ['READING_NOT_FOUND'] });
    expect(await deleteReadingAction('r-1')).toEqual({ ok: false, errors: ['READING_NOT_FOUND'] });
  });

  test('recordPastReadingAction calls POST /library/books/:id/readings with kind past', async () => {
    const change = { bookId: 'book-1', displayedShelf: DisplayedShelf.FINISHED, undo: null };
    respond(201, change);

    expect(await recordPastReadingAction('book-1', { startedOn: '2009-03', finishedOn: '2009-04' })).toEqual({
      ok: true,
      data: change,
    });
    expect(lastRequest().url).toBe(`${API_URL}/library/books/book-1/readings`);
    expect(lastRequest().init.method).toBe('POST');
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({
      kind: 'past',
      startedOn: '2009-03',
      finishedOn: '2009-04',
    });
  });

  test('putReadingRating and rateReadingAction call PUT /library/readings/:id/rating expecting 204', async () => {
    respondEmpty(204);

    expect(await putReadingRating('r/1', { rating: 4, visibility: Visibility.PUBLIC })).toEqual({
      ok: true,
      data: null,
    });
    expect(lastRequest().url).toBe(`${API_URL}/library/readings/r%2F1/rating`);
    expect(lastRequest().init.method).toBe('PUT');
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ rating: 4, visibility: 'public' });

    respondEmpty(204);
    expect(await rateReadingAction('r-1', { rating: null, visibility: 'private' })).toEqual({
      ok: true,
      data: null,
    });
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({ rating: null, visibility: 'private' });

    respond(400, { message: ['RATING_INVALID'] });
    expect(await rateReadingAction('r-1', { rating: 6, visibility: 'private' })).toEqual({
      ok: false,
      errors: ['RATING_INVALID'],
    });
  });

  test('postBookQuote and saveQuoteAction call POST /library/books/:id/quotes expecting 201 { quoteId }', async () => {
    respond(201, { quoteId: 'q-1' });

    expect(
      await postBookQuote('book/1', {
        readingId: 'r-1',
        text: 'Capitu tinha olhos de ressaca.',
        page: 64,
        visibility: Visibility.PRIVATE,
      }),
    ).toEqual({ ok: true, data: { quoteId: 'q-1' } });
    expect(lastRequest().url).toBe(`${API_URL}/library/books/book%2F1/quotes`);
    expect(lastRequest().init.method).toBe('POST');
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({
      readingId: 'r-1',
      text: 'Capitu tinha olhos de ressaca.',
      page: 64,
      visibility: 'private',
    });

    respond(201, { unexpected: true });
    expect(await postBookQuote('book-1', { text: 'Trecho', page: 10, visibility: 'private' })).toEqual({
      ok: false,
      status: 201,
      errors: ['DEFAULT_API_ERROR'],
      details: [],
    });

    respond(400, { message: ['QUOTE_PAGE_OVER_TOTAL'] });
    expect(
      await saveQuoteAction('book-1', { readingId: 'r-1', text: 'Trecho', page: 999, visibility: 'private' }),
    ).toEqual({
      ok: false,
      errors: ['QUOTE_PAGE_OVER_TOTAL'],
    });
  });

  test('patchQuote and updateQuoteAction call PATCH /library/quotes/:id expecting 204', async () => {
    respondEmpty(204);

    expect(await patchQuote('q/1', { text: 'Novo trecho', page: 12, visibility: Visibility.PUBLIC })).toEqual({
      ok: true,
      data: null,
    });
    expect(lastRequest().url).toBe(`${API_URL}/library/quotes/q%2F1`);
    expect(lastRequest().init.method).toBe('PATCH');
    expect(JSON.parse(String(lastRequest().init.body))).toEqual({
      text: 'Novo trecho',
      page: 12,
      visibility: 'public',
    });

    respond(404, { message: ['QUOTE_NOT_FOUND'] });
    expect(await updateQuoteAction('q-1', { visibility: 'private' })).toEqual({
      ok: false,
      errors: ['QUOTE_NOT_FOUND'],
    });
  });

  test('deleteQuote and deleteQuoteAction call DELETE /library/quotes/:id expecting 204', async () => {
    respondEmpty(204);

    expect(await deleteQuote('q/1')).toEqual({ ok: true, data: null });
    expect(lastRequest().url).toBe(`${API_URL}/library/quotes/q%2F1`);
    expect(lastRequest().init.method).toBe('DELETE');

    respond(404, { message: ['QUOTE_NOT_FOUND'] });
    expect(await deleteQuoteAction('q-1')).toEqual({ ok: false, errors: ['QUOTE_NOT_FOUND'] });
  });

  test('postRestoreQuote and restoreQuoteAction call POST /library/quotes/:id/restore expecting 204', async () => {
    respondEmpty(204);

    expect(await postRestoreQuote('q/1')).toEqual({ ok: true, data: null });
    expect(lastRequest().url).toBe(`${API_URL}/library/quotes/q%2F1/restore`);
    expect(lastRequest().init.method).toBe('POST');

    respond(404, { message: ['QUOTE_NOT_FOUND'] });
    expect(await restoreQuoteAction('q-1')).toEqual({ ok: false, errors: ['QUOTE_NOT_FOUND'] });
  });
});

describe('library and catalog error translations in pt-BR', () => {
  const catalogCodes = [
    'INVALID_ISBN',
    'ISBN_NOT_FOUND',
    'CATALOG_SOURCE_UNAVAILABLE',
    'SEARCH_QUERY_TOO_SHORT',
    'WORK_TITLE_TOO_SHORT',
    'WORK_AUTHOR_REQUIRED',
    'EXTERNAL_BOOK_NOT_FOUND',
    'EXTERNAL_BOOK_INCOMPLETE',
  ] as const;

  test.each([...Object.values(LibraryErrors), ...catalogCodes, 'INVALID_PARTIAL_DATE'])(
    'errors.%s is translated',
    (code) => {
      const message = (ptBR.errors as Record<string, unknown>)[code];
      expect(typeof message).toBe('string');
      expect((message as string).length).toBeGreaterThan(0);
    },
  );
});
