import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { expect, test, vi } from 'vitest';
import type { PlatformPermission } from '@literaclubs/shared';
import ptBR from '../../../../../messages/pt-BR.json';
import { AccessProvider } from '../../components/access-provider.component';
import { AdminPanelShell } from '../../components/admin-panel-shell.component';

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/roles',
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/modules/auth', () => ({
  useSessionUser: () => ({
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Helena Duarte',
    email: 'helena@exemplo.com',
  }),
  signOutAction: vi.fn(),
}));

function renderPanel(permissions: readonly PlatformPermission[]) {
  return render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <AccessProvider permissions={permissions}>
        <AdminPanelShell>
          <p>conteúdo</p>
        </AdminPanelShell>
      </AccessProvider>
    </NextIntlClientProvider>,
  );
}

test('the sidebar shows the panel badge and only the sections the person can use', () => {
  renderPanel(['roles.manage']);
  expect(screen.getByText('Painel')).toBeTruthy();
  expect(screen.getByText('Plataforma')).toBeTruthy();
  expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['/admin', '/admin/roles']);
  expect(screen.getByText('conteúdo')).toBeTruthy();
});

test('without any usable item the panel still renders the page, with no section in the menu', () => {
  renderPanel(['metrics.view']);
  expect(screen.queryByText('Plataforma')).toBeNull();
  expect(screen.queryByRole('heading', { name: 'Nada para você aqui ainda' })).toBeNull();
  expect(screen.getByText('conteúdo')).toBeTruthy();
});

test('the 404 a page answers (/admin/roles without roles.manage) reaches the person instead of the empty state', () => {
  const silenceReact = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  function RolesWithoutPermission(): never {
    throw new Error('NEXT_NOT_FOUND');
  }
  expect(() =>
    render(
      <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
        <AccessProvider permissions={['metrics.view']}>
          <AdminPanelShell>
            <RolesWithoutPermission />
          </AdminPanelShell>
        </AccessProvider>
      </NextIntlClientProvider>,
    ),
  ).toThrow('NEXT_NOT_FOUND');
  silenceReact.mockRestore();
});
