import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { expect, test, vi } from 'vitest';
import type { RoleDetailDTO } from '@literaclubs/access';
import { PLATFORM_PERMISSIONS, type PlatformPermission } from '@literaclubs/shared';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { RoleList } from '../../components/role-list.component';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/modules/access/data/access.actions', () => ({ createRoleAction: vi.fn() }));

const TOMAS = { id: '00000000-0000-4000-8000-000000000002', name: 'Tomás Ribeiro' };
const CURADORIA_ID = '00000000-0000-4000-8000-0000000000c1';

const MODERATOR_PERMISSIONS: PlatformPermission[] = [
  'reports.review',
  'content.hide',
  'account.warn',
  'account.suspend',
  'club.suspend',
  'links.manage',
];

const superAdmin: RoleDetailDTO = {
  ref: 'super_admin',
  id: '00000000-0000-4000-8000-0000000000a1',
  key: 'super_admin',
  name: 'Super admin',
  description: 'Acesso a tudo no painel, inclusive a esta área.',
  isSystem: true,
  permissions: [...PLATFORM_PERMISSIONS],
  lockedPermissions: ['roles.manage'],
  unavailablePermissions: [],
  assignable: true,
  version: 3,
  peopleCount: 2,
  updatedAt: '2026-10-02T15:00:00.000Z',
  updatedBy: TOMAS,
};

const moderator: RoleDetailDTO = {
  ref: 'moderator',
  id: '00000000-0000-4000-8000-0000000000a2',
  key: 'moderator',
  name: 'Moderação',
  description: 'Cuida das denúncias e do que aparece nos clubes.',
  isSystem: true,
  permissions: MODERATOR_PERMISSIONS,
  lockedPermissions: [],
  unavailablePermissions: ['roles.manage'],
  assignable: true,
  version: 1,
  peopleCount: 1,
  updatedAt: '2026-11-28T12:00:00.000Z',
  updatedBy: null,
};

const userRole: RoleDetailDTO = {
  ref: 'user',
  id: '00000000-0000-4000-8000-0000000000a4',
  key: 'user',
  name: 'Pessoa usuária',
  description: 'Toda conta da plataforma. Não abre o painel.',
  isSystem: true,
  permissions: [],
  lockedPermissions: [],
  unavailablePermissions: [...PLATFORM_PERMISSIONS],
  assignable: false,
  version: 1,
  peopleCount: 12480,
  updatedAt: '2026-08-03T12:00:00.000Z',
  updatedBy: null,
};

const curadoria: RoleDetailDTO = {
  ref: CURADORIA_ID,
  id: CURADORIA_ID,
  key: null,
  name: 'Curadoria de catálogo',
  description: 'Mantém obras, edições e gêneros em ordem.',
  isSystem: false,
  permissions: ['catalog.review', 'catalog.edit', 'genres.manage'],
  lockedPermissions: [],
  unavailablePermissions: ['roles.manage'],
  assignable: true,
  version: 2,
  peopleCount: 1,
  updatedAt: '2026-11-19T12:00:00.000Z',
  updatedBy: { id: '00000000-0000-4000-8000-000000000003', name: null },
};

function renderList(roles: readonly RoleDetailDTO[]) {
  return render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <RoleList roles={roles} />
    </NextIntlClientProvider>,
  );
}

function row(name: string): HTMLElement {
  const link = screen.getByText(name).closest('a');
  if (!link) throw new Error(`No row for ${name}`);
  return link;
}

test('system roles come before team roles; a full role reads "Todas"', () => {
  renderList([curadoria, superAdmin, moderator]);
  const groups = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  expect(groups).toEqual(['Do sistema', 'Criados pela equipe']);
  expect(within(row('Super admin')).getByText('Todas')).toBeTruthy();
  expect(within(row('Super admin')).getByText(`${PLATFORM_PERMISSIONS.length} permissões`)).toBeTruthy();
});

test('no team role shows the empty state', () => {
  renderList([superAdmin, moderator]);
  expect(screen.getByText('Nenhum papel criado pela equipe')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Novo papel' })).toBeTruthy();
});

test('each row opens the role by its ref and shows the system tag and key only where they apply', () => {
  renderList([superAdmin, curadoria]);
  expect(row('Super admin').getAttribute('href')).toBe('/admin/roles/super_admin');
  expect(row('Curadoria de catálogo').getAttribute('href')).toBe(`/admin/roles/${CURADORIA_ID}`);
  expect(within(row('Super admin')).getByText('Sistema')).toBeTruthy();
  expect(within(row('Super admin')).getByText('super_admin')).toBeTruthy();
  expect(within(row('Curadoria de catálogo')).queryByText('Sistema')).toBeNull();
});

test('the permission column reads the count, or "0 administrativas" for a role without any', () => {
  renderList([moderator, userRole]);
  expect(within(row('Moderação')).getByText('6')).toBeTruthy();
  expect(within(row('Moderação')).getByText('permissões')).toBeTruthy();
  expect(within(row('Pessoa usuária')).getByText('0')).toBeTruthy();
  expect(within(row('Pessoa usuária')).getByText('administrativas')).toBeTruthy();
});

test('people are counted with the locale formatter and the right plural', () => {
  renderList([userRole, moderator]);
  expect(within(row('Pessoa usuária')).getByText('12.480')).toBeTruthy();
  expect(within(row('Pessoa usuária')).getByText('pessoas')).toBeTruthy();
  expect(within(row('Moderação')).getByText('pessoa')).toBeTruthy();
});

test('a role nobody has reads "0 pessoas" (pt-BR plural rules would say "0 pessoa")', () => {
  renderList([{ ...curadoria, peopleCount: 0 }]);
  expect(within(row('Curadoria de catálogo')).getByText('pessoas')).toBeTruthy();
});

test('the last change shows the localized date and who made it, or "Sistema"', () => {
  renderList([superAdmin, moderator, curadoria]);
  expect(within(row('Super admin')).getByText('2 de out. de 2026')).toBeTruthy();
  expect(within(row('Super admin')).getByText('Tomás Ribeiro')).toBeTruthy();
  expect(within(row('Moderação')).getByText('Sistema', { selector: 'b' })).toBeTruthy();
  expect(within(row('Curadoria de catálogo')).getByText('conta removida')).toBeTruthy();
});

test('an instant is shown in the display zone: 01:30 UTC on Dec 3 is still Dec 2 in São Paulo', () => {
  renderList([{ ...curadoria, updatedAt: '2026-12-03T01:30:00.000Z' }]);
  expect(within(row('Curadoria de catálogo')).getByText('2 de dez. de 2026')).toBeTruthy();
  expect(within(row('Curadoria de catálogo')).getByRole('time').getAttribute('datetime')).toBe(
    '2026-12-03T01:30:00.000Z',
  );
});

test('a permission key this build does not know is not counted and does not break the row', () => {
  const withUnknownKey = {
    ...moderator,
    permissions: [...MODERATOR_PERMISSIONS, 'reports.escalate'],
  } as unknown as RoleDetailDTO;
  renderList([withUnknownKey]);
  expect(within(row('Moderação')).getByText('6')).toBeTruthy();
});
