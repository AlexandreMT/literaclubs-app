import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { ClubModeratorDefaultsDTO, RoleDetailDTO, TeamMemberDTO } from '@literaclubs/access';
import type { PlatformPermission } from '@literaclubs/shared';
import type { ApiResult } from '@/modules/account/data/auth-api.client';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../../../messages/pt-BR.json';
import { savedDefaults } from '@/modules/access/__tests__/mock/club-defaults.mock';
import { allRoles, helena, joana, tomas } from '@/modules/access/__tests__/mock/team.mock';
import ClubModeratorsPage from '../../page';

const { myAccess, roles, team, defaults } = vi.hoisted(() => ({
  myAccess: vi.fn<() => Promise<PlatformPermission[]>>(),
  roles: vi.fn<() => Promise<ApiResult<RoleDetailDTO[]>>>(),
  team: vi.fn<() => Promise<ApiResult<TeamMemberDTO[]>>>(),
  defaults: vi.fn<() => Promise<ApiResult<ClubModeratorDefaultsDTO>>>(),
}));

vi.mock('@/modules/access/data/access-api.client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/access/data/access-api.client')>()),
  fetchMyAccess: myAccess,
  fetchRoles: roles,
  fetchTeam: team,
  fetchClubModeratorDefaults: defaults,
}));
vi.mock('@/modules/access/data/access.actions', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: (): never => {
    throw new Error('NEXT_NOT_FOUND');
  },
  usePathname: () => '/admin/roles/club-moderators',
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

beforeEach(() => {
  for (const spy of [myAccess, roles, team, defaults]) spy.mockReset();
  myAccess.mockResolvedValue(['roles.manage']);
  roles.mockResolvedValue({ ok: true, data: allRoles });
  team.mockResolvedValue({ ok: true, data: [helena, joana, tomas] });
  defaults.mockResolvedValue({ ok: true, data: savedDefaults });
});

async function renderPage() {
  const page = await ClubModeratorsPage();
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {page}
    </NextIntlClientProvider>,
  );
}

test('M1: the "Moderação de clubes" tab with the counts and the saved defaults', async () => {
  await renderPage();
  const tabs = screen.getAllByRole('link').filter((link) => link.closest('nav'));
  expect(tabs.map((tab) => [tab.textContent, tab.getAttribute('aria-current')])).toEqual([
    ['Papéis5', null],
    ['Pessoas da equipe3', null],
    ['Moderação de clubes', 'page'],
  ]);
  expect(
    screen.getByRole('switch', { name: 'Remover e suspender membros: ativa por padrão' }).getAttribute('aria-checked'),
  ).toBe('false');
  expect(screen.getAllByRole('switch')).toHaveLength(11);
});

test('a failed read of the defaults reaches the error state', async () => {
  defaults.mockResolvedValue({ ok: false, status: 500, errors: ['DEFAULT_API_ERROR'], details: [] });
  await expect(renderPage()).rejects.toThrow();
});

test('the page is also 404 on its own without roles.manage', async () => {
  myAccess.mockResolvedValue(['metrics.view']);
  await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND');
});
