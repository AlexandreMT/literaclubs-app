import { render, screen } from '@testing-library/react';
import { createTranslator, NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { MyProfileDTO } from '@literaclubs/account';
import type { ReadingGoalProgressDTO } from '@literaclubs/gamification';
import type { ApiResult } from '@/shared/api/authenticated-api.client';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../messages/pt-BR.json';
import { fetchMyProfile } from '@/modules/account/data/profile-api.client';
import { helena } from '@/modules/account/__tests__/mock/profile.mock';
import { fetchGoalProgress } from '@/modules/gamification/data/goals-api.client';
import ProfileRoute, { instant } from '../../page';

const { router, toast } = vi.hoisted(() => ({
  router: { refresh: vi.fn<() => void>() },
  toast: { success: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() },
}));

vi.mock('next-intl/server', () => ({
  getTranslations: (namespace: string) =>
    Promise.resolve(createTranslator({ locale: 'pt-BR', messages: ptBR, namespace: namespace as 'profile' })),
}));
vi.mock('@/modules/account/data/profile-api.client', () => ({ fetchMyProfile: vi.fn() }));
vi.mock('@/modules/account/data/profile.actions', () => ({
  updateAboutAction: vi.fn(),
  updateLocationAction: vi.fn(),
  requestEmailChangeAction: vi.fn(),
  changePasswordAction: vi.fn(),
}));
vi.mock('@/modules/gamification/data/goals-api.client', () => ({ fetchGoalProgress: vi.fn() }));
vi.mock('@/modules/gamification/data/goals.actions', () => ({ setGoalsEnabledAction: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next/server', () => ({ connection: async () => undefined }));
vi.mock('sonner', () => ({ toast }));

const getMyProfile = vi.mocked(fetchMyProfile);
const getGoalProgress = vi.mocked(fetchGoalProgress);

beforeEach(() => {
  getMyProfile.mockReset();
  getGoalProgress.mockReset();
  router.refresh.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

test('marks the route as dynamic per request (instant = false)', () => {
  expect(instant).toBe(false);
});

test('fetches profile and goal progress and renders GoalsSettingsSection after ProfilePage', async () => {
  const profileResult: ApiResult<MyProfileDTO> = { ok: true, data: helena };
  const goalResult: ApiResult<ReadingGoalProgressDTO> = {
    ok: true,
    data: { year: 2026, enabled: false, finished: 14, reached: false },
  };
  getMyProfile.mockResolvedValue(profileResult);
  getGoalProgress.mockResolvedValue(goalResult);

  const ui = await ProfileRoute();
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );

  expect(getGoalProgress).toHaveBeenCalledWith(new Date().getUTCFullYear());
  expect(screen.getByRole('heading', { level: 1, name: 'Seu perfil' })).toBeTruthy();
  expect(screen.getByRole('switch', { name: 'Metas de leitura' }).getAttribute('aria-checked')).toBe('false');
});

test('omits GoalsSettingsSection when fetchGoalProgress fails so /profile stays available', async () => {
  getMyProfile.mockResolvedValue({ ok: true, data: helena });
  getGoalProgress.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });

  const ui = await ProfileRoute();
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );

  expect(screen.getByRole('heading', { level: 1, name: 'Seu perfil' })).toBeTruthy();
  expect(screen.queryByRole('switch', { name: 'Metas de leitura' })).toBeNull();
});

test('throws when fetchMyProfile fails so app/error.tsx handles it', async () => {
  getMyProfile.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });
  getGoalProgress.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });

  await expect(ProfileRoute()).rejects.toThrow('503');
});
