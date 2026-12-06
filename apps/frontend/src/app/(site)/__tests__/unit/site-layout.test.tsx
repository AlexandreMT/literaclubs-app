import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { PlatformPermission } from '@literaclubs/shared';
import ptBR from '../../../../../messages/pt-BR.json';
import { fetchPlatformPermissions } from '@/modules/access/data/access-proxy-api.client';
import { getSessionToken } from '@/modules/account/data/session';
import SiteLayout from '../../layout';

vi.mock('@/modules/account/data/session', () => ({ getSessionToken: vi.fn() }));
vi.mock('@/modules/access/data/access-proxy-api.client', () => ({ fetchPlatformPermissions: vi.fn() }));
vi.mock('@/modules/account', () => ({ signOutAction: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ refresh: vi.fn<() => void>() }),
}));

const getToken = vi.mocked(getSessionToken);
const getPermissions = vi.mocked(fetchPlatformPermissions);

async function renderLayout() {
  const ui = await SiteLayout({ children: <p>conteúdo</p> });
  return render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  getToken.mockReset();
  getPermissions.mockReset();
});

test('the layout wraps the page in the site header, a main and the footer', async () => {
  getToken.mockResolvedValue(null);
  await renderLayout();

  expect(screen.getByRole('banner')).toBeTruthy();
  expect(screen.getByRole('main').textContent).toContain('conteúdo');
  expect(screen.getByRole('contentinfo')).toBeTruthy();
});

test('a visitor sees the visitor actions and never calls /me/access', async () => {
  getToken.mockResolvedValue(null);
  await renderLayout();

  expect(screen.getAllByText('Criar conta').length).toBeGreaterThan(0);
  expect(screen.queryByText('Sair')).toBeNull();
  expect(screen.queryByRole('link', { name: 'Painel' })).toBeNull();
  expect(getPermissions).not.toHaveBeenCalled();
});

test('a signed-in reader sees account actions without the Painel link', async () => {
  getToken.mockResolvedValue('valid-jwt');
  getPermissions.mockResolvedValue([]);
  await renderLayout();

  expect(getPermissions).toHaveBeenCalledWith('valid-jwt');
  expect(screen.getAllByText('Minha biblioteca').length).toBeGreaterThan(0);
  expect(screen.queryByRole('link', { name: 'Painel' })).toBeNull();
});

test('a signed-in person with any platform permission sees the Painel link to /admin', async () => {
  getToken.mockResolvedValue('admin-jwt');
  getPermissions.mockResolvedValue(['reports.review'] as PlatformPermission[]);
  await renderLayout();

  expect(getPermissions).toHaveBeenCalledWith('admin-jwt');
  expect(screen.getByRole('link', { name: 'Painel' }).getAttribute('href')).toBe('/admin');
});

test('when /me/access fails, the site still renders normally without the Painel link', async () => {
  getToken.mockResolvedValue('valid-jwt');
  getPermissions.mockResolvedValue(null);
  await renderLayout();

  expect(screen.getByRole('main').textContent).toContain('conteúdo');
  expect(screen.getAllByText('Minha biblioteca').length).toBeGreaterThan(0);
  expect(screen.queryByRole('link', { name: 'Painel' })).toBeNull();
});
