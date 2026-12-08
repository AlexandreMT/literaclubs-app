import { render, screen } from '@testing-library/react';
import { createTranslator, NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { BookPageDTO, DisplayedShelf, ReadingStatus, Visibility } from '@literaclubs/library';
import type { ApiResult } from '@/shared/api/authenticated-api.client';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../../../messages/pt-BR.json';
import { fetchBookPage } from '@/modules/library/data/library-api.client';
import BookRoute, { generateMetadata, instant } from '../../page';

const { notFoundMock, redirectMock, router } = vi.hoisted(() => ({
  notFoundMock: vi.fn<() => never>(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  redirectMock: vi.fn<(url: string) => never>((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  router: {
    push: vi.fn<() => void>(),
    replace: vi.fn<() => void>(),
    refresh: vi.fn<() => void>(),
  },
}));

vi.mock('next-intl/server', () => ({
  getTranslations: (namespace: string) =>
    Promise.resolve(
      createTranslator({ locale: 'pt-BR', messages: ptBR, namespace: namespace as 'library.book.metadata' }),
    ),
}));
vi.mock('next/navigation', () => ({
  notFound: notFoundMock,
  redirect: redirectMock,
  useRouter: () => router,
}));
vi.mock('@/modules/library/data/library-api.client', () => ({
  fetchBookPage: vi.fn(),
}));
vi.mock('@/modules/library/data/library.actions', () => ({
  updateReadingProgressAction: vi.fn(),
  updateReadingAction: vi.fn(),
  updateReadingNotesAction: vi.fn(),
  rateReadingAction: vi.fn(),
  deleteReadingAction: vi.fn(),
  saveQuoteAction: vi.fn(),
  updateQuoteAction: vi.fn(),
  deleteQuoteAction: vi.fn(),
  restoreQuoteAction: vi.fn(),
  recordPastReadingAction: vi.fn(),
  startReadingAction: vi.fn(),
  changeStatusAction: vi.fn(),
  moveToShelfAction: vi.fn(),
  markReadAction: vi.fn(),
  removeBookAction: vi.fn(),
  undoAction: vi.fn(),
}));
vi.mock('@/app/(site)/library/_compose/edition-picker.actions', () => ({
  listEditionsAction: vi.fn(),
  importEditionAction: vi.fn(),
}));

const getBookPage = vi.mocked(fetchBookPage);

const samplePage: BookPageDTO = {
  bookId: 'book-1',
  work: {
    workId: 'work-1',
    title: 'Dom Casmurro',
    authors: ['Machado de Assis'],
    unreviewed: false,
    defaultEdition: { editionId: 'ed-1', pageCount: 256, publishedYear: 2019 },
  },
  displayedShelf: 'reading' as DisplayedShelf,
  preferredEditionId: 'ed-1',
  rereadCount: 0,
  readings: [
    {
      readingId: 'r-1',
      number: 1,
      status: 'reading' as ReadingStatus,
      totalPages: 256,
      startedOn: '2026-11-12',
      progress: { kind: 'page', value: 112 },
      ratingVisibility: 'private' as Visibility,
      isUndated: false,
    },
  ],
  selected: {
    readingId: 'r-1',
    number: 1,
    status: 'reading' as ReadingStatus,
    totalPages: 256,
    startedOn: '2026-11-12',
    progress: { kind: 'page', value: 112 },
    ratingVisibility: 'private' as Visibility,
    isUndated: false,
  },
  quotes: [],
};

beforeEach(() => {
  getBookPage.mockReset();
  notFoundMock.mockClear();
  redirectMock.mockClear();
  router.push.mockReset();
  router.replace.mockReset();
  router.refresh.mockReset();
});

test('marks the route as dynamic per request (instant = false) and exposes metadata', async () => {
  expect(instant).toBe(false);
  getBookPage.mockResolvedValue({ ok: true, data: samplePage });

  expect(
    await generateMetadata({
      params: Promise.resolve({ bookId: 'book-1' }),
      searchParams: Promise.resolve({}),
    }),
  ).toEqual({ title: 'Dom Casmurro' });
});

test('fetches book page with optional reading number and renders BookPage', async () => {
  const result: ApiResult<BookPageDTO> = { ok: true, data: samplePage };
  getBookPage.mockResolvedValue(result);

  const ui = await BookRoute({
    params: Promise.resolve({ bookId: 'book-1' }),
    searchParams: Promise.resolve({ reading: '1' }),
  });

  expect(getBookPage).toHaveBeenCalledWith('book-1', 1);
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );
  expect(screen.getByRole('heading', { level: 1, name: 'Dom Casmurro' })).toBeTruthy();
});

test('calls notFound on 404 BOOK_NOT_FOUND and redirects on 400 READING_NUMBER_INVALID or malformed reading param', async () => {
  getBookPage.mockResolvedValueOnce({
    ok: false,
    status: 404,
    errors: ['BOOK_NOT_FOUND'],
    details: [],
  });
  await expect(
    BookRoute({
      params: Promise.resolve({ bookId: 'missing-id' }),
      searchParams: Promise.resolve({}),
    }),
  ).rejects.toThrow('NEXT_NOT_FOUND');
  expect(notFoundMock).toHaveBeenCalledTimes(1);

  getBookPage.mockResolvedValueOnce({
    ok: false,
    status: 400,
    errors: ['READING_NUMBER_INVALID'],
    details: [],
  });
  await expect(
    BookRoute({
      params: Promise.resolve({ bookId: 'book-1' }),
      searchParams: Promise.resolve({ reading: '9' }),
    }),
  ).rejects.toThrow('NEXT_REDIRECT:/library/books/book-1');

  await expect(
    BookRoute({
      params: Promise.resolve({ bookId: 'book-1' }),
      searchParams: Promise.resolve({ reading: 'abc' }),
    }),
  ).rejects.toThrow('NEXT_REDIRECT:/library/books/book-1');
});

test('throws on 500/503 so app/error.tsx handles it', async () => {
  getBookPage.mockResolvedValue({
    ok: false,
    status: 503,
    errors: ['DEFAULT_API_ERROR'],
    details: [],
  });

  await expect(
    BookRoute({
      params: Promise.resolve({ bookId: 'book-1' }),
      searchParams: Promise.resolve({}),
    }),
  ).rejects.toThrow('503');
});
