import { render, screen } from '@testing-library/react';
import { createTranslator, NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { ReadingGoalProgressDTO } from '@literaclubs/gamification';
import type { DisplayedShelf, LibraryBooksDTO } from '@literaclubs/library';
import type { ApiResult } from '@/shared/api/authenticated-api.client';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../../messages/pt-BR.json';
import { fetchGoalProgress } from '@/modules/gamification/data/goals-api.client';
import { fetchBooks } from '@/modules/library/data/library-api.client';
import { grandeSertao, ursula } from '@/modules/library/__tests__/mock/shelves.mock';
import LibraryBooksRoute, { generateMetadata, instant } from '../../page';

const { router, toast } = vi.hoisted(() => ({
  router: { push: vi.fn<() => void>(), refresh: vi.fn<() => void>() },
  toast: vi.fn<(message: string) => void>(),
}));

vi.mock('next-intl/server', () => ({
  getTranslations: (namespace: string) =>
    Promise.resolve(
      createTranslator({ locale: 'pt-BR', messages: ptBR, namespace: namespace as 'library.books.metadata' }),
    ),
}));
vi.mock('@/modules/library/data/library-api.client', () => ({ fetchBooks: vi.fn() }));
vi.mock('@/modules/gamification/data/goals-api.client', () => ({ fetchGoalProgress: vi.fn() }));
vi.mock('@/modules/library/data/library.actions', () => ({
  removeBookAction: vi.fn(),
  moveToShelfAction: vi.fn(),
  startReadingAction: vi.fn(),
  markReadAction: vi.fn(),
  changeStatusAction: vi.fn(),
  undoAction: vi.fn(),
}));
vi.mock('@/app/(site)/library/_compose/add-book.actions', () => ({
  searchBooksAction: vi.fn(),
  addSearchResultAction: vi.fn(),
  addManualBookAction: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));

const getBooks = vi.mocked(fetchBooks);
const getGoalProgress = vi.mocked(fetchGoalProgress);

const sampleBooks: LibraryBooksDTO = {
  items: [grandeSertao, ursula],
  page: 1,
  pageSize: 24,
  total: 2,
  counts: {
    reading: 0,
    paused: 0,
    to_read: 1,
    wishlist: 0,
    finished: 1,
    abandoned: 0,
  },
  years: [2026],
};

beforeEach(() => {
  getBooks.mockReset();
  getGoalProgress.mockReset();
  router.push.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
});

test('marks the route as dynamic per request (instant = false) and exposes metadata title', async () => {
  expect(instant).toBe(false);
  expect(await generateMetadata()).toEqual({ title: 'Todos os livros' });
});

test('fetches books with default params and renders LibraryBooks without calling fetchGoalProgress', async () => {
  const result: ApiResult<LibraryBooksDTO> = { ok: true, data: sampleBooks };
  getBooks.mockResolvedValue(result);

  const ui = await LibraryBooksRoute({ searchParams: Promise.resolve({}) });
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );

  expect(getBooks).toHaveBeenCalledWith({ shelf: undefined, year: undefined, page: 1 });
  expect(getGoalProgress).not.toHaveBeenCalled();
  expect(screen.getByRole('heading', { level: 1, name: 'Todos os livros' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Adicionar livro' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Grande Sertão: Veredas' })).toBeTruthy();
});

test('parses valid searchParams, fetches goal progress for year view, and falls back safely on invalid or failed goal', async () => {
  const goalResult: ApiResult<ReadingGoalProgressDTO> = {
    ok: true,
    data: { year: 2026, enabled: true, target: 24, finished: 14, reached: false },
  };
  getBooks.mockResolvedValue({ ok: true, data: { ...sampleBooks, finishedInYear: 14 } });
  getGoalProgress.mockResolvedValue(goalResult);

  const uiYear = await LibraryBooksRoute({
    searchParams: Promise.resolve({ shelf: 'paused', year: '2026', view: 'list', page: '3' }),
  });
  expect(getBooks).toHaveBeenLastCalledWith({ shelf: undefined, year: 2026, page: 3 });
  expect(getGoalProgress).toHaveBeenCalledWith(2026);

  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {uiYear}
    </NextIntlClientProvider>,
  );
  expect(screen.getByRole('button', { name: 'Lista' }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.getByText((_, node) => node?.tagName === 'SPAN' && node.textContent === 'Meta: 14 de 24')).toBeTruthy();
  unmount();

  getGoalProgress.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });
  const uiGoalFailed = await LibraryBooksRoute({
    searchParams: Promise.resolve({ year: '2026' }),
  });
  const { unmount: unmountFallback } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {uiGoalFailed}
    </NextIntlClientProvider>,
  );
  expect(screen.getByRole('heading', { level: 2, name: '14 livros lidos em 2026' })).toBeTruthy();
  expect(screen.queryByText(/Meta:/)).toBeNull();
  unmountFallback();

  getBooks.mockResolvedValue({ ok: true, data: sampleBooks });
  await LibraryBooksRoute({
    searchParams: Promise.resolve({
      shelf: 'invalid-shelf',
      year: '999',
      view: 'bogus',
      page: '0',
    }),
  });
  expect(getBooks).toHaveBeenLastCalledWith({ shelf: undefined, year: undefined, page: 1 });

  await LibraryBooksRoute({
    searchParams: Promise.resolve({
      shelf: 'paused' as DisplayedShelf,
      page: ['2', '3'],
    }),
  });
  expect(getBooks).toHaveBeenLastCalledWith({ shelf: 'paused', year: undefined, page: 1 });
});

test('throws when fetchBooks fails so app/error.tsx handles it', async () => {
  getBooks.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });

  await expect(LibraryBooksRoute({ searchParams: Promise.resolve({}) })).rejects.toThrow('503');
});
