import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { ReadingGoalProgressDTO } from '@literaclubs/gamification';
import type { LibraryShelvesDTO } from '@literaclubs/library';
import type { ApiResult } from '@/shared/api/authenticated-api.client';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../messages/pt-BR.json';
import { fetchGoalProgress } from '@/modules/gamification/data/goals-api.client';
import { fetchShelves } from '@/modules/library/data/library-api.client';
import { fullShelves } from '@/modules/library/__tests__/mock/shelves.mock';
import LibraryRoute, { instant } from '../../page';

const { router, toast } = vi.hoisted(() => ({
  router: { refresh: vi.fn<() => void>() },
  toast: vi.fn<(message: string) => void>(),
}));

vi.mock('@/modules/library/data/library-api.client', () => ({ fetchShelves: vi.fn() }));
vi.mock('@/modules/gamification/data/goals-api.client', () => ({ fetchGoalProgress: vi.fn() }));
vi.mock('@/modules/gamification/data/goals.actions', () => ({
  setGoalAction: vi.fn(),
  removeGoalAction: vi.fn(),
  setGoalsEnabledAction: vi.fn(),
}));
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
vi.mock('next/server', () => ({ connection: async () => undefined }));
vi.mock('sonner', () => ({ toast }));

const getShelves = vi.mocked(fetchShelves);
const getGoalProgress = vi.mocked(fetchGoalProgress);

beforeEach(() => {
  getShelves.mockReset();
  getGoalProgress.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
});

test('marks the route as dynamic per request (instant = false)', () => {
  expect(instant).toBe(false);
});

test('fetches shelves and goal progress in parallel and renders ReadingGoalSummary', async () => {
  const result: ApiResult<LibraryShelvesDTO> = { ok: true, data: fullShelves };
  const goalResult: ApiResult<ReadingGoalProgressDTO> = {
    ok: true,
    data: { year: 2026, enabled: true, target: 24, finished: 14, reached: false },
  };
  getShelves.mockResolvedValue(result);
  getGoalProgress.mockResolvedValue(goalResult);

  const ui = await LibraryRoute();
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );

  expect(getGoalProgress).toHaveBeenCalledWith(new Date().getUTCFullYear());
  expect(screen.getByRole('heading', { level: 1, name: 'Sua estante' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Adicionar livro' })).toBeTruthy();
  expect(
    screen.getByText((_, node) => node?.tagName === 'SPAN' && node.textContent === 'Em 2026: 14 de 24 livros'),
  ).toBeTruthy();
  expect(screen.getByRole('progressbar', { name: 'Meta do ano' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Torto Arado' })).toBeTruthy();
});

test('the library page shows its own count when the goal call fails', async () => {
  getShelves.mockResolvedValue({ ok: true, data: fullShelves });
  getGoalProgress.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });

  const ui = await LibraryRoute();
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );

  expect(screen.getByText('14 livros lidos em 2026')).toBeTruthy();
  expect(screen.queryByRole('progressbar', { name: 'Meta do ano' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Definir meta' })).toBeNull();
});

test('throws when fetchShelves fails so app/error.tsx handles it', async () => {
  getShelves.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });
  getGoalProgress.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });

  await expect(LibraryRoute()).rejects.toThrow('503');
});
