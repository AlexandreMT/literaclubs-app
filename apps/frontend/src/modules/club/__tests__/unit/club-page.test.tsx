import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { expect, test } from 'vitest';
import type { ClubViewDTO } from '@literaclubs/club';
import type { VideoProvider } from '@literaclubs/shared';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ClubPage } from '../../components/club-page.component';
import { completeDraftView } from '../mock/club-draft.mock';

const published = (overrides: Partial<ClubViewDTO> = {}) =>
  completeDraftView({
    status: 'published',
    memberCount: 1,
    publishedAt: '2026-12-14T12:00:00.000Z',
    ...overrides,
  });

function renderPage(club: ClubViewDTO) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubPage club={club} currentReadings={null} />
    </NextIntlClientProvider>,
  );
}

test('shows the enlarged card with every genre, the description, meetings, join policy and rules', () => {
  renderPage(published());

  expect(screen.getByRole('heading', { level: 1, name: 'Sertões e Veredas' })).toBeTruthy();
  expect(screen.getByText('Literatura brasileira, Romance')).toBeTruthy();
  expect(screen.getByText(/Um romance brasileiro por mês/)).toBeTruthy();
  expect(screen.getAllByText('Híbrido · Belo Horizonte').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Mensal').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Com aprovação').length).toBeGreaterThan(0);
  expect(screen.getByText(/Respeite quem pensa diferente/)).toBeTruthy();
  expect(screen.queryByText('Rascunho')).toBeNull();
});

test('a club without cover shows the default cover', () => {
  renderPage(published({ coverUrl: null }));
  const card = screen.getByRole('article');
  expect(within(card).getByRole('img', { hidden: true }).getAttribute('src')).toBe('/images/club-cover-default.webp');
});

test('a draft shows the Rascunho badge and a link back to the wizard', () => {
  renderPage(completeDraftView({ furthestStep: 'meetings' }));
  expect(screen.getByText('Rascunho')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Continuar editando' }).getAttribute('href')).toBe(
    '/clubs/new?step=meetings',
  );
});

test('shows the intro video section when club.introVideo is set and omits it when null', () => {
  renderPage(published({ introVideoUrl: null, introVideo: null }));
  expect(screen.queryByRole('heading', { level: 2, name: 'Apresentação' })).toBeNull();

  renderPage(
    published({
      introVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      introVideo: {
        url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        provider: 'youtube' as VideoProvider,
        videoId: 'dQw4w9WgXcQ',
        embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
        watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
      },
    }),
  );
  expect(screen.getByRole('heading', { level: 2, name: 'Apresentação' })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Reproduzir Sertões e Veredas \(YouTube\)/ })).toBeTruthy();
});
