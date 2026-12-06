import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { PlatformPermission } from '@literaclubs/shared';
import ptBR from '../../../../../messages/pt-BR.json';
import { AccessProvider } from '../../components/access-provider.component';
import { AdminPanelShell } from '../../components/admin-panel-shell.component';

const { push } = vi.hoisted(() => ({ push: vi.fn<(href: string) => void>() }));

let pathname = '/admin/roles';

vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push }),
}));

vi.mock('@/shared/session', () => ({
  useSessionUser: () => ({
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Helena Duarte',
    email: 'helena@exemplo.com',
  }),
}));

const signOutAction = vi.fn<() => Promise<never>>();

beforeEach(() => {
  push.mockReset();
  signOutAction.mockReset();
  pathname = '/admin/roles';
});

function renderPanel(permissions: readonly PlatformPermission[]) {
  return render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <AccessProvider permissions={permissions}>
        <AdminPanelShell signOutAction={signOutAction}>
          <p>conteúdo</p>
        </AdminPanelShell>
      </AccessProvider>
    </NextIntlClientProvider>,
  );
}

test('the sidebar shows Visão geral and Plataforma for metrics.view + roles.manage, highlighting only the active route', () => {
  renderPanel(['metrics.view', 'roles.manage']);

  expect(screen.getByText('Painel')).toBeTruthy();
  expect(screen.getByText('Plataforma')).toBeTruthy();
  const dashboardLink = screen.getByRole('link', { name: 'Visão geral' });
  const rolesLink = screen.getByRole('link', { name: 'Papéis e permissões' });
  expect(dashboardLink.getAttribute('href')).toBe('/admin');
  expect(rolesLink.getAttribute('href')).toBe('/admin/roles');
  expect(dashboardLink.className).not.toContain('bg-sidebar-accent');
  expect(rolesLink.className).toContain('bg-sidebar-accent');
  expect(screen.getByText('conteúdo')).toBeTruthy();
});

test('on /admin, Visão geral is active and Papéis e permissões is not', () => {
  pathname = '/admin';
  renderPanel(['metrics.view', 'roles.manage']);

  expect(screen.getByRole('link', { name: 'Visão geral' }).className).toContain('bg-sidebar-accent');
  expect(screen.getByRole('link', { name: 'Papéis e permissões' }).className).not.toContain('bg-sidebar-accent');
});

test('without any usable item (reports.review) there is no sidebar: the logo and badge move to the top bar', () => {
  renderPanel(['reports.review']);

  expect(screen.queryByText('Visão geral')).toBeNull();
  expect(screen.queryByText('Plataforma')).toBeNull();
  expect(screen.queryByRole('heading', { name: 'Nada para você aqui ainda' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Alternar menu lateral' })).toBeNull();
  expect(screen.queryByRole('complementary')).toBeNull();
  expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/admin']);
  expect(screen.getByText('Painel')).toBeTruthy();
  expect(screen.getByText('conteúdo')).toBeTruthy();
});

test('the user menu leads back to the public site (/)', async () => {
  renderPanel(['roles.manage']);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'Menu do usuário' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Voltar ao site' }));
  expect(push).toHaveBeenCalledWith('/');
});

test('the 404 a page answers (/admin/roles without roles.manage) reaches the person instead of the empty state', () => {
  const silenceReact = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  function RolesWithoutPermission(): never {
    throw new Error('NEXT_NOT_FOUND');
  }
  expect(() =>
    render(
      <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
        <AccessProvider permissions={['reports.review']}>
          <AdminPanelShell signOutAction={signOutAction}>
            <RolesWithoutPermission />
          </AdminPanelShell>
        </AccessProvider>
      </NextIntlClientProvider>,
    ),
  ).toThrow('NEXT_NOT_FOUND');
  silenceReact.mockRestore();
});
