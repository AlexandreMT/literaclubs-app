import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { expect, test, vi } from 'vitest';
import ptBR from '../../../../../messages/pt-BR.json';
import { SiteFooter } from '../../site-footer.component';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn<() => void>() }) }));

function renderFooter() {
  return render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <SiteFooter />
    </NextIntlClientProvider>,
  );
}

test('the footer shows the brand and the marketplace disclaimer', () => {
  renderFooter();

  expect(screen.getByText('LiteraClubs')).toBeTruthy();
  expect(screen.getByText(/não é parte da negociação/)).toBeTruthy();
});

test('the legal links point to their English routes', () => {
  renderFooter();

  const nav = screen.getByRole('navigation', { name: 'Documentos legais' });
  const hrefOf = (name: string) => within(nav).getByRole('link', { name }).getAttribute('href');
  expect(hrefOf('Termos de uso')).toBe('/terms');
  expect(hrefOf('Privacidade e LGPD')).toBe('/privacy');
  expect(hrefOf('Regras de trocas e vendas')).toBe('/marketplace-rules');
});

test('the footer does not render the language switcher', () => {
  renderFooter();

  expect(screen.queryByRole('button', { name: /Idioma/ })).toBeNull();
});
