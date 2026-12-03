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

test('without any usable item the panel shows the empty state instead of the content', () => {
  renderPanel(['metrics.view']);
  expect(screen.getByRole('heading', { name: 'Nada para você aqui ainda' })).toBeTruthy();
  expect(screen.queryByText('Plataforma')).toBeNull();
  expect(screen.queryByText('conteúdo')).toBeNull();
});
