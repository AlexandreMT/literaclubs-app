import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { RoleDetailDTO, TeamMemberDTO } from '@literaclubs/access';
import type { PlatformPermission } from '@literaclubs/shared';
import type { ApiResult } from '@/shared/api/authenticated-api.client';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../../messages/pt-BR.json';
import RolesError from '../../error';
import RolesPage from '../../page';

const { myAccess, roles, team } = vi.hoisted(() => ({
  myAccess: vi.fn<() => Promise<PlatformPermission[]>>(),
  roles: vi.fn<() => Promise<ApiResult<RoleDetailDTO[]>>>(),
  team: vi.fn<() => Promise<ApiResult<TeamMemberDTO[]>>>(),
}));

vi.mock('@/modules/access/data/access-api.client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/access/data/access-api.client')>()),
  fetchMyAccess: myAccess,
  fetchRoles: roles,
  fetchTeam: team,
}));

vi.mock('@/modules/access/data/access.actions', () => ({ createRoleAction: vi.fn() }));

vi.mock('next/navigation', () => ({
  notFound: (): never => {
    throw new Error('NEXT_NOT_FOUND');
  },
  usePathname: () => '/admin/roles',
  useRouter: () => ({ push: vi.fn() }),
}));

const moderator: RoleDetailDTO = {
  ref: 'moderator',
  id: '00000000-0000-4000-8000-0000000000a2',
  key: 'moderator',
  name: 'Moderação',
  description: 'Cuida das denúncias e do que aparece nos clubes.',
  isSystem: true,
  permissions: ['reports.review'],
  lockedPermissions: [],
  unavailablePermissions: ['roles.manage'],
  assignable: true,
  version: 1,
  peopleCount: 1,
  updatedAt: '2026-11-28T12:00:00.000Z',
  updatedBy: null,
};

const joana: TeamMemberDTO = {
  account: {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Joana Bastos',
    email: 'joana@exemplo.com',
    locale: 'pt-BR',
    createdAt: '2026-03-01T12:00:00.000Z',
  },
  roles: [{ role: moderator, assignedAt: '2026-06-04T12:00:00.000Z', assignedBy: null, lock: null }],
};

beforeEach(() => {
  myAccess.mockReset();
  roles.mockReset();
  team.mockReset();
  myAccess.mockResolvedValue(['roles.manage']);
});

function renderWithIntl(ui: React.ReactNode) {
  return render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );
}

test('the page shows the head with the role and team counts, the tabs and the list', async () => {
  roles.mockResolvedValue({ ok: true, data: [moderator] });
  team.mockResolvedValue({ ok: true, data: [joana] });
  renderWithIntl(await RolesPage());

  expect(screen.getByRole('heading', { level: 1, name: 'Papéis e permissões' })).toBeTruthy();
  const tabs = screen.getAllByRole('link').filter((link) => link.closest('nav'));
  expect(tabs.map((tab) => [tab.textContent, tab.getAttribute('href')])).toEqual([
    ['Papéis1', '/admin/roles'],
    ['Pessoas da equipe1', '/admin/roles/people'],
    ['Moderação de clubes', '/admin/roles/club-moderators'],
  ]);
  expect(tabs[0].getAttribute('aria-current')).toBe('page');
  expect(screen.getAllByRole('button', { name: 'Novo papel' }).length).toBeGreaterThan(0);
  expect(screen.getByText('Moderação')).toBeTruthy();
});

test('a failed read of the roles reaches the error state', async () => {
  roles.mockResolvedValue({ ok: false, status: 0, errors: ['DEFAULT_API_ERROR'], details: [] });
  team.mockResolvedValue({ ok: true, data: [] });
  await expect(RolesPage()).rejects.toThrow();
});

test('a failed read of the team reaches the error state', async () => {
  roles.mockResolvedValue({ ok: true, data: [moderator] });
  team.mockResolvedValue({ ok: false, status: 500, errors: ['DEFAULT_API_ERROR'], details: [] });
  await expect(RolesPage()).rejects.toThrow();
});

test('the page is also 404 on its own without roles.manage', async () => {
  myAccess.mockResolvedValue(['metrics.view']);
  await expect(RolesPage()).rejects.toThrow('NEXT_NOT_FOUND');
});

test('the error state says nothing changed and tries again', async () => {
  const retry = vi.fn<() => void>();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  renderWithIntl(<RolesError error={new Error('boom')} retry={retry} />);
  expect(screen.getByRole('alert').textContent).toContain('Não conseguimos carregar os papéis.');
  await userEvent.setup().click(screen.getByRole('button', { name: 'Tentar de novo' }));
  expect(retry).toHaveBeenCalledOnce();
});
