import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { PlatformPermission } from '@literaclubs/shared';
import ptBR from '../../../../../../messages/pt-BR.json';
import { AccessUnavailableError } from '@/modules/access/data/access-api.client';
import AdminLayout from '../../layout';
import AdminPage from '../../page';

const { myAccess, redirect } = vi.hoisted(() => ({
  myAccess: vi.fn<() => Promise<PlatformPermission[]>>(),
  redirect: vi.fn((href: string): never => {
    throw new Error(`NEXT_REDIRECT ${href}`);
  }),
}));

vi.mock('@/modules/access/data/access-api.client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/access/data/access-api.client')>()),
  fetchMyAccess: myAccess,
}));

vi.mock('next/navigation', () => ({
  notFound: (): never => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect,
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

beforeEach(() => {
  myAccess.mockReset();
  redirect.mockClear();
});

test('/admin is 404 for someone who does not open the panel', async () => {
  myAccess.mockResolvedValue([]);
  await expect(AdminLayout({ children: null })).rejects.toThrow('NEXT_NOT_FOUND');
});

test('a failed read of the permissions reaches the error page instead of becoming a 404', async () => {
  myAccess.mockRejectedValue(new AccessUnavailableError(500));
  await expect(AdminLayout({ children: null })).rejects.toBeInstanceOf(AccessUnavailableError);
});

test('the layout opens the panel with the menu of the person', async () => {
  myAccess.mockResolvedValue(['roles.manage']);
  render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      {await AdminLayout({ children: <p>conteúdo</p> })}
    </NextIntlClientProvider>,
  );
  expect(screen.getByRole('link', { name: 'Papéis e permissões' }).getAttribute('href')).toBe('/admin/roles');
  expect(screen.getByText('conteúdo')).toBeTruthy();
});

test('/admin goes to the first item the person can use', async () => {
  myAccess.mockResolvedValue(['metrics.view', 'roles.manage']);
  await expect(AdminPage()).rejects.toThrow('NEXT_REDIRECT /admin/roles');
});

test('/admin stays put and shows the empty state when no item is usable yet', async () => {
  myAccess.mockResolvedValue(['metrics.view']);
  render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      {await AdminPage()}
    </NextIntlClientProvider>,
  );
  expect(screen.getByRole('heading', { name: 'Nada para você aqui ainda' })).toBeTruthy();
  expect(redirect).not.toHaveBeenCalled();
});

test('/admin page is also 404 on its own for someone who does not open the panel', async () => {
  myAccess.mockResolvedValue([]);
  await expect(AdminPage()).rejects.toThrow('NEXT_NOT_FOUND');
});
