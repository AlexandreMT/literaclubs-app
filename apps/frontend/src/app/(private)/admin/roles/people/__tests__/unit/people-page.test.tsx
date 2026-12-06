import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { RoleDetailDTO, TeamMemberDTO } from '@literaclubs/access';
import type { AuthenticatedUser, PlatformPermission } from '@literaclubs/shared';
import type { ApiResult } from '@/modules/account/data/auth-api.client';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../../../messages/pt-BR.json';
import { allRoles, HELENA_ID, helena, joana, tomas } from '@/modules/access/__tests__/mock/team.mock';
import TeamPage from '../../page';

const { myAccess, roles, team, sessionUser } = vi.hoisted(() => ({
  myAccess: vi.fn<() => Promise<PlatformPermission[]>>(),
  roles: vi.fn<() => Promise<ApiResult<RoleDetailDTO[]>>>(),
  team: vi.fn<(search?: string) => Promise<ApiResult<TeamMemberDTO[]>>>(),
  sessionUser: vi.fn<() => Promise<AuthenticatedUser | null>>(),
}));

vi.mock('@/modules/access/data/access-api.client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/access/data/access-api.client')>()),
  fetchMyAccess: myAccess,
  fetchRoles: roles,
  fetchTeam: team,
}));
vi.mock('@/modules/account/data/session', () => ({ getSessionUser: sessionUser }));
vi.mock('@/modules/access/data/access.actions', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: (): never => {
    throw new Error('NEXT_NOT_FOUND');
  },
  usePathname: () => '/admin/roles/people',
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

beforeEach(() => {
  for (const spy of [myAccess, roles, team, sessionUser]) spy.mockReset();
  myAccess.mockResolvedValue(['roles.manage']);
  roles.mockResolvedValue({ ok: true, data: allRoles });
  team.mockImplementation(async (search) => ({ ok: true, data: search ? [joana] : [helena, joana, tomas] }));
  sessionUser.mockResolvedValue({ id: HELENA_ID, name: 'Helena Duarte', email: 'helena@literaclubs.com.br' });
});

async function renderPage(search?: string) {
  const page = await TeamPage({
    params: Promise.resolve({}),
    searchParams: Promise.resolve(search === undefined ? {} : { search }),
  });
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {page}
    </NextIntlClientProvider>,
  );
}

test('P1: the "Pessoas da equipe" tab with the counts, "Atribuir papel" and the team', async () => {
  await renderPage();
  const tabs = screen.getAllByRole('link').filter((link) => link.closest('nav'));
  expect(tabs.map((tab) => [tab.textContent, tab.getAttribute('aria-current')])).toEqual([
    ['Papéis5', null],
    ['Pessoas da equipe3', 'page'],
    ['Moderação de clubes', null],
  ]);
  expect(screen.getByRole('button', { name: 'Atribuir papel' })).toBeTruthy();
  expect(screen.getByText('3 pessoas')).toBeTruthy();
  expect(screen.getByText('Você')).toBeTruthy();
});

test('the search narrows the list while the tab still counts the whole team', async () => {
  await renderPage('  jo ');
  expect(team).toHaveBeenCalledWith('jo');
  expect(screen.getByText('1 pessoa')).toBeTruthy();
  expect(screen.getByRole<HTMLInputElement>('searchbox').value).toBe('jo');
  expect(screen.getAllByRole('link').find((link) => link.getAttribute('aria-current'))?.textContent).toBe(
    'Pessoas da equipe3',
  );
});

test('a failed read of the team reaches the error state', async () => {
  team.mockResolvedValue({ ok: false, status: 500, errors: ['DEFAULT_API_ERROR'], details: [] });
  await expect(renderPage()).rejects.toThrow();
});

test('the page is also 404 on its own without roles.manage', async () => {
  myAccess.mockResolvedValue(['metrics.view']);
  await expect(renderPage()).rejects.toThrow('NEXT_NOT_FOUND');
});
