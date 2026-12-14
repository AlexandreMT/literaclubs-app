import { render, screen } from '@testing-library/react';
import { createTranslator, NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { ClubViewDTO } from '@literaclubs/club';
import type { ApiResult } from '@/shared/api/authenticated-api.client';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../../messages/pt-BR.json';
import { fetchCurrentDraft } from '@/modules/club/data/club-api.client';
import { draftView } from '@/modules/club/__tests__/mock/club-draft.mock';
import NewClubRoute, { instant } from '../../page';

const { cookieValue } = vi.hoisted(() => ({ cookieValue: { current: undefined as string | undefined } }));

vi.mock('next-intl/server', () => ({
  getTranslations: (namespace: string) =>
    Promise.resolve(createTranslator({ locale: 'pt-BR', messages: ptBR, namespace: namespace as 'club.wizard' })),
}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (name === 'lc_tz' && cookieValue.current ? { value: cookieValue.current } : undefined),
  }),
}));
vi.mock('@/modules/club/data/club-api.client', () => ({ fetchCurrentDraft: vi.fn() }));
vi.mock('@/modules/club/data/club.actions', () => ({
  startDraftAction: vi.fn(),
  saveDraftStepAction: vi.fn(),
  currentDraftAction: vi.fn(),
  checkSlugAction: vi.fn(async () => ({ ok: true, data: { slug: 'x', available: true, suggestion: null } })),
  searchGenresAction: vi.fn(async () => ({ ok: true, data: [] })),
  removeCoverAction: vi.fn(),
  discardDraftAction: vi.fn(),
  publishDraftAction: vi.fn(),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }),
}));

const getDraft = vi.mocked(fetchCurrentDraft);

beforeEach(() => {
  getDraft.mockReset();
  cookieValue.current = undefined;
});

async function renderRoute(searchParams: Record<string, string>, draft: ClubViewDTO | null) {
  const result: ApiResult<ClubViewDTO | null> = { ok: true, data: draft };
  getDraft.mockResolvedValue(result);
  const ui = await NewClubRoute({ searchParams: Promise.resolve(searchParams) });
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );
}

test('renders per request', () => {
  expect(instant).toBe(false);
});

test('a step ahead of the draft shows the furthest step reached', async () => {
  await renderRoute({ step: 'access' }, draftView({ furthestStep: 'audience' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Quem vai ler junto?' })).toBeTruthy();
});

test('the review without a draft shows step 1', async () => {
  await renderRoute({ step: 'review' }, null);
  expect(screen.getByRole('heading', { level: 1, name: 'Como o seu clube se chama?' })).toBeTruthy();
});

test('a draft and no step offers to resume it', async () => {
  await renderRoute({}, draftView({ furthestStep: 'meetings' }));
  expect(screen.getByRole('link', { name: 'Continuar de onde parei' })).toBeTruthy();
  expect(screen.queryByRole('heading', { level: 1, name: /Como o seu clube/ })).toBeNull();
});

test('the time zone of a new club comes from the lc_tz cookie', async () => {
  cookieValue.current = encodeURIComponent('Europe/Lisbon');
  await renderRoute({ step: 'meetings' }, draftView({ furthestStep: 'meetings' }));
  expect(screen.getByRole('combobox', { name: 'Fuso horário' }).textContent).toContain('Lisbon');
});

test('a draft that cannot be read throws for the error page', async () => {
  getDraft.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });
  await expect(NewClubRoute({ searchParams: Promise.resolve({}) })).rejects.toThrow('503');
});
