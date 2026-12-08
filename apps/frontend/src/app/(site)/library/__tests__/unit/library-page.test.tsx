import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { LibraryShelvesDTO } from '@literaclubs/library';
import type { ApiResult } from '@/shared/api/authenticated-api.client';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../messages/pt-BR.json';
import { fetchShelves } from '@/modules/library/data/library-api.client';
import { fullShelves } from '@/modules/library/__tests__/mock/shelves.mock';
import LibraryRoute, { instant } from '../../page';

const { router, toast } = vi.hoisted(() => ({
  router: { refresh: vi.fn<() => void>() },
  toast: vi.fn<(message: string) => void>(),
}));

vi.mock('@/modules/library/data/library-api.client', () => ({ fetchShelves: vi.fn() }));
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

const getShelves = vi.mocked(fetchShelves);

beforeEach(() => {
  getShelves.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
});

test('marks the route as dynamic per request (instant = false)', () => {
  expect(instant).toBe(false);
});

test('fetches shelves and renders LibraryShelves', async () => {
  const result: ApiResult<LibraryShelvesDTO> = { ok: true, data: fullShelves };
  getShelves.mockResolvedValue(result);

  const ui = await LibraryRoute();
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );

  expect(screen.getByRole('heading', { level: 1, name: 'Sua estante' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Adicionar livro' })).toBeTruthy();
  expect(screen.getByText('14 livros lidos em 2026')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Torto Arado' })).toBeTruthy();
});

test('throws when fetchShelves fails so app/error.tsx handles it', async () => {
  getShelves.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });

  await expect(LibraryRoute()).rejects.toThrow('503');
});
