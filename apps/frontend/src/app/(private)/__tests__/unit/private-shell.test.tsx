import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { PlatformPermission } from '@literaclubs/shared';
import ptBR from '../../../../../messages/pt-BR.json';
import { AccessProvider } from '@/modules/access/components/access-provider.component';
import { PrivateShell } from '../../private-shell.component';

const { push } = vi.hoisted(() => ({ push: vi.fn<(href: string) => void>() }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ push }),
}));

vi.mock('@/modules/auth', () => ({
  useSessionUser: () => ({
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Joana Bastos',
    email: 'joana@exemplo.com',
  }),
  signOutAction: vi.fn(),
}));

beforeEach(() => {
  push.mockReset();
});

function renderShell(permissions: readonly PlatformPermission[]) {
  return render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <AccessProvider permissions={permissions}>
        <PrivateShell>
          <p>conteúdo</p>
        </PrivateShell>
      </AccessProvider>
    </NextIntlClientProvider>,
  );
}

async function openUserMenu() {
  await userEvent.setup().click(screen.getByRole('button', { name: 'Menu do usuário' }));
}

test('the admin panel link does not show without a platform permission', async () => {
  renderShell([]);
  await openUserMenu();
  expect(screen.getByText('Perfil')).toBeTruthy();
  expect(screen.queryByText('Painel administrativo')).toBeNull();
});

test('the admin panel link shows with any platform permission and leads to /admin', async () => {
  renderShell(['metrics.view']);
  await openUserMenu();
  await userEvent.setup().click(screen.getByRole('menuitem', { name: 'Painel administrativo' }));
  expect(push).toHaveBeenCalledWith('/admin');
});

test('the admin panel link comes before Perfil', async () => {
  renderShell(['roles.manage']);
  await openUserMenu();
  const items = screen.getAllByRole('menuitem').map((item) => item.textContent);
  expect(items).toEqual(['Painel administrativo', 'Perfil', 'Sair']);
});
