import { render, screen, within } from '@testing-library/react';
import { createTranslator, NextIntlClientProvider } from 'next-intl';
import { expect, test, vi } from 'vitest';
import ptBR from '../../../../../messages/pt-BR.json';
import LandingPage, { generateMetadata } from '../../page';

vi.mock('next-intl/server', () => ({
  getTranslations: (namespace: string) =>
    Promise.resolve(createTranslator({ locale: 'pt-BR', messages: ptBR, namespace: namespace as 'landing' })),
}));

function renderPage() {
  return render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <LandingPage />
    </NextIntlClientProvider>,
  );
}

const hrefOf = (name: string | RegExp) => screen.getByRole('link', { name }).getAttribute('href');

test('the hero states the value and offers the two ways in', () => {
  renderPage();

  expect(
    screen.getByRole('heading', { level: 1, name: 'Ler é só o começo. Existe um clube esperando por você.' }),
  ).toBeTruthy();
  expect(hrefOf('Encontrar um clube')).toBe('/clubs');
  expect(hrefOf('Explorar no mapa-múndi')).toBe('/clubs?view=map');
  expect(
    screen.getByRole('img', {
      name: 'Leitores de diferentes gerações compartilhando livros e uma conversa acolhedora em uma biblioteca',
    }),
  ).toBeTruthy();
});

test('the three pillars are there', () => {
  renderPage();

  for (const name of ['Clubes que parecem cursos', 'Sua biblioteca, em camadas', 'Trocas com reputação']) {
    expect(screen.getByRole('heading', { name })).toBeTruthy();
  }
});

test('the featured clubs link to their pages', () => {
  renderPage();

  expect(hrefOf(/Café com Clarice/)).toBe('/clubs/cafe-com-clarice');
  expect(hrefOf(/Órbita Sci-Fi/)).toBe('/clubs/orbita-scifi');
  expect(hrefOf(/Midnight Classics/)).toBe('/clubs/midnight-classics');
  expect(hrefOf('Ver todos')).toBe('/clubs');
});

test('member counts go through the locale formatter', () => {
  renderPage();

  expect(screen.getByText('1.842 membros', { exact: false })).toBeTruthy();
  const card = screen.getByRole('link', { name: /Café com Clarice/ });
  expect(within(card).getByText('A Hora da Estrela')).toBeTruthy();
});

test('member counts read naturally at the edges', () => {
  const t = createTranslator({ locale: 'pt-BR', messages: ptBR, namespace: 'landing.clubs' });

  expect(t('members', { count: 1 })).toBe('1 membro');
  expect(t('members', { count: 0 })).toBe('0 membros');
});

test('the page gives search engines its title and description', async () => {
  const metadata = await generateMetadata();
  const title = 'LiteraClubs — a rede social dos clubes de leitura';

  expect(metadata.title).toBe(title);
  expect(String(metadata.description).startsWith('Participe ou crie clubes de leitura')).toBe(true);
  expect(metadata.openGraph?.title).toBe(title);
  expect(metadata.openGraph?.description).toBe(metadata.description);
});
