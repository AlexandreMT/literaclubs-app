import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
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
  notFound: (): never => {
    throw new Error('NEXT_NOT_FOUND');
  },
  usePathname: () => '/admin',
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('@/shared/session', () => ({
  useSessionUser: () => ({
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Helena Duarte',
    email: 'helena@exemplo.com',
  }),
}));

vi.mock('@/modules/account', () => ({
  signOutAction: vi.fn(),
}));

beforeEach(() => {
  myAccess.mockReset();
});

test('/admin is 404 for someone who does not open the panel', async () => {
  myAccess.mockResolvedValue([]);
  await expect(PrivateGroupLayout({ children: null })).rejects.toThrow('NEXT_NOT_FOUND');
});

test('a failed read of the permissions reaches the error page instead of becoming a 404', async () => {
  myAccess.mockRejectedValue(new AccessUnavailableError(500));
  await expect(PrivateGroupLayout({ children: null })).rejects.toBeInstanceOf(AccessUnavailableError);
});

test('the layout opens the admin panel shell with the menu of the person', async () => {
  myAccess.mockResolvedValue(['metrics.view', 'roles.manage']);
  render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      {await PrivateGroupLayout({ children: <p>conteúdo</p> })}
    </NextIntlClientProvider>,
  );

  expect(screen.getByRole('link', { name: 'Visão geral' }).getAttribute('href')).toBe('/admin');
  expect(screen.getByRole('link', { name: 'Papéis e permissões' }).getAttribute('href')).toBe('/admin/roles');
  expect(screen.getByText('conteúdo')).toBeTruthy();
});
