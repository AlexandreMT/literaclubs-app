import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import type { PlatformPermission } from '@literaclubs/shared';
import ptBR from '../../../../../messages/pt-BR.json';
import { AccessUnavailableError } from '@/modules/access/data/access-api.client';
import PrivateGroupLayout from '../../layout';

const { myAccess } = vi.hoisted(() => ({ myAccess: vi.fn<() => Promise<PlatformPermission[]>>() }));

vi.mock('@/modules/access/data/access-api.client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/access/data/access-api.client')>()),
  fetchMyAccess: myAccess,
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ push: vi.fn() }),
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
  myAccess.mockReset();
});

async function renderLayout() {
  const layout: ReactElement = await PrivateGroupLayout({ children: <p>conteúdo</p> });
  render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      {layout}
    </NextIntlClientProvider>,
  );
  await userEvent.setup().click(screen.getByRole('button', { name: 'Menu do usuário' }));
}

test('the layout hands the platform permissions to the shell', async () => {
  myAccess.mockResolvedValue(['roles.manage']);
  await renderLayout();
  expect(screen.getByText('Painel administrativo')).toBeTruthy();
});

test('a failed read of the permissions counts as none: the app opens without the panel link', async () => {
  myAccess.mockRejectedValue(new AccessUnavailableError(500));
  await renderLayout();
  expect(screen.getByText('conteúdo')).toBeTruthy();
  expect(screen.getByText('Perfil')).toBeTruthy();
  expect(screen.queryByText('Painel administrativo')).toBeNull();
});

test('any other failure still bubbles up', async () => {
  myAccess.mockRejectedValue(new Error('NEXT_REDIRECT'));
  await expect(PrivateGroupLayout({ children: null })).rejects.toThrow('NEXT_REDIRECT');
});
