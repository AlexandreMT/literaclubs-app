import { fireEvent, render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import ptBR from '../../../../../messages/pt-BR.json';
import { SiteHeader } from '../../site-header.component';

let pathname = '/';
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ refresh: vi.fn<() => void>() }),
}));
vi.mock('@/i18n/locale.actions', () => ({
  setLocale: vi.fn(async () => ({ ok: true as const })),
}));

beforeEach(() => {
  pathname = '/';
});

function renderHeader(isSignedIn: boolean, adminPanelHref?: string) {
  return render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <SiteHeader
        isSignedIn={isSignedIn}
        adminPanelHref={adminPanelHref}
        signOutAction={vi.fn<() => Promise<void>>()}
      />
    </NextIntlClientProvider>,
  );
}

const hrefOf = (scope: HTMLElement, name: string) => within(scope).getByRole('link', { name }).getAttribute('href');

test('the logo leads home', () => {
  renderHeader(false);

  expect(screen.getByRole('link', { name: 'LiteraClubs' }).getAttribute('href')).toBe('/');
});

test('the main nav lists the three sections', () => {
  renderHeader(false);

  const nav = screen.getByRole('navigation', { name: 'Principal' });
  expect(hrefOf(nav, 'Clubes')).toBe('/clubs');
  expect(hrefOf(nav, 'Trocas & Vendas')).toBe('/marketplace');
  expect(hrefOf(nav, 'Para criadores')).toBe('/for-creators');
});

test('the section of the current page is marked', () => {
  pathname = '/clubs/cafe-com-clarice';
  renderHeader(false);

  const nav = screen.getByRole('navigation', { name: 'Principal' });
  expect(within(nav).getByRole('link', { name: 'Clubes' }).getAttribute('aria-current')).toBe('page');
  expect(within(nav).getByRole('link', { name: 'Trocas & Vendas' }).getAttribute('aria-current')).toBeNull();
});

test('no section is marked on the home page', () => {
  renderHeader(false);

  const nav = screen.getByRole('navigation', { name: 'Principal' });
  expect(nav.querySelector('[aria-current]')).toBeNull();
});

test('a visitor gets Entrar and Criar conta', () => {
  renderHeader(false);

  expect(hrefOf(document.body, 'Entrar')).toBe('/sign-in');
  expect(hrefOf(document.body, 'Criar conta')).toBe('/sign-up');
  expect(screen.queryByRole('link', { name: 'Perfil' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Sair' })).toBeNull();
});

test('a signed-in person gets Perfil, Minha biblioteca and Sair', () => {
  renderHeader(true);

  expect(hrefOf(document.body, 'Perfil')).toBe('/profile');
  expect(hrefOf(document.body, 'Minha biblioteca')).toBe('/library');
  const signOut = screen.getByRole('button', { name: 'Sair' });
  expect(signOut.getAttribute('type')).toBe('submit');
  expect(signOut.closest('form')).not.toBeNull();
  expect(screen.queryByRole('link', { name: 'Entrar' })).toBeNull();
});

test.each([false, true])('showing the header never signs anyone out (signed in: %s)', (isSignedIn) => {
  const { container } = renderHeader(isSignedIn);

  expect(container.querySelector('a[href="/sign-out"]')).toBeNull();
});

test('the phone menu carries the nav and the visitor secondary link', () => {
  renderHeader(false);

  fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));

  const dialog = screen.getByRole('dialog', { name: 'Menu' });
  expect(hrefOf(dialog, 'Clubes')).toBe('/clubs');
  expect(hrefOf(dialog, 'Trocas & Vendas')).toBe('/marketplace');
  expect(hrefOf(dialog, 'Para criadores')).toBe('/for-creators');
  expect(hrefOf(dialog, 'Entrar')).toBe('/sign-in');
});

test('the phone menu carries Perfil for a signed-in person', () => {
  renderHeader(true);

  fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));

  const dialog = screen.getByRole('dialog', { name: 'Menu' });
  expect(hrefOf(dialog, 'Perfil')).toBe('/profile');
  expect(hrefOf(dialog, 'Minha biblioteca')).toBe('/library');
  const signOut = within(dialog).getByRole('button', { name: 'Sair' });
  expect(signOut.getAttribute('type')).toBe('submit');
  expect(signOut.closest('form')).not.toBeNull();
  expect(dialog.querySelector('a[href="/sign-out"]')).toBeNull();
});

test('choosing a link closes the phone menu', () => {
  renderHeader(false);
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));

  fireEvent.click(within(screen.getByRole('dialog', { name: 'Menu' })).getByRole('link', { name: 'Clubes' }));

  expect(screen.queryByRole('dialog')).toBeNull();
});

test('a signed-in reader without adminPanelHref sees no Painel link in the bar or phone menu', () => {
  renderHeader(true);

  expect(screen.queryByRole('link', { name: 'Painel' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
  const dialog = screen.getByRole('dialog', { name: 'Menu' });
  expect(within(dialog).queryByRole('link', { name: 'Painel administrativo' })).toBeNull();
});

test('a visitor never sees Painel even if adminPanelHref is provided', () => {
  renderHeader(false, '/admin');

  expect(screen.queryByRole('link', { name: 'Painel' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
  const dialog = screen.getByRole('dialog', { name: 'Menu' });
  expect(within(dialog).queryByRole('link', { name: 'Painel administrativo' })).toBeNull();
});

test('a signed-in person with adminPanelHref gets Painel in the bar and Painel administrativo in the phone menu', () => {
  renderHeader(true, '/admin');

  expect(hrefOf(document.body, 'Painel')).toBe('/admin');
  fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
  const dialog = screen.getByRole('dialog', { name: 'Menu' });
  expect(hrefOf(dialog, 'Painel administrativo')).toBe('/admin');

  fireEvent.click(within(dialog).getByRole('link', { name: 'Painel administrativo' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('the top bar renders the language switcher', () => {
  renderHeader(false);

  const trigger = screen.getByRole('button', { name: 'Idioma: Português (Brasil)' });
  expect(trigger.querySelector('span')?.className).toContain('hidden sm:inline');
});

test('the phone menu renders the language switcher with a visible label', () => {
  renderHeader(false);

  fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));

  const dialog = screen.getByRole('dialog', { name: 'Menu' });
  const switcher = within(dialog).getByRole('button', { name: 'Idioma: Português (Brasil)' });
  expect(switcher.querySelector('span')?.className ?? '').not.toContain('hidden');
});
