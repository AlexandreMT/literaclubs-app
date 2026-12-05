import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import ptBR from '../../../../../messages/pt-BR.json';
import { getSessionUser } from '@/modules/auth/data/session';
import SiteLayout from '../../layout';

vi.mock('@/modules/auth/data/session', () => ({ getSessionUser: vi.fn() }));
vi.mock('@/modules/auth', () => ({ signOutAction: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  useRouter: () => ({ refresh: vi.fn<() => void>() }),
}));

const getUser = vi.mocked(getSessionUser);

async function renderLayout() {
  const ui = await SiteLayout({ children: <p>conteúdo</p> });
  return render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  getUser.mockReset();
});

test('the layout wraps the page in the site header, a main and the footer', async () => {
  getUser.mockResolvedValue(null);
  await renderLayout();

  expect(screen.getByRole('banner')).toBeTruthy();
  expect(screen.getByRole('main').textContent).toContain('conteúdo');
  expect(screen.getByRole('contentinfo')).toBeTruthy();
});

test('a visitor sees the visitor actions', async () => {
  getUser.mockResolvedValue(null);
  await renderLayout();

  expect(screen.getAllByText('Criar conta').length).toBeGreaterThan(0);
  expect(screen.queryByText('Sair')).toBeNull();
});

test('a signed-in person sees the account actions', async () => {
  getUser.mockResolvedValue({ id: 'u1', name: 'Ana', email: 'ana@example.com' });
  await renderLayout();

  expect(screen.getAllByText('Minha biblioteca').length).toBeGreaterThan(0);
});
