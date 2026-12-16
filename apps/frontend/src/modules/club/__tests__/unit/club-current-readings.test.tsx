import { render, screen, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { expect, test } from 'vitest';
import type { ClubViewDTO, CurrentClubReadingsDTO } from '@literaclubs/club';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ClubCurrentReadings } from '../../components/club-current-readings.component';
import { ClubPage } from '../../components/club-page.component';
import { completeDraftView } from '../mock/club-draft.mock';
import { currentReadings } from '../mock/club-reading.mock';

function renderSection(data: CurrentClubReadingsDTO) {
  return render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubCurrentReadings clubSlug="classicos-de-domingo" data={data} />
    </NextIntlClientProvider>,
  );
}

test('lists the readings in the order received, each with its stage, discussion and link', () => {
  renderSection(currentReadings());

  const section = screen.getByRole('region', { name: 'Lendo agora' });
  const items = within(section).getAllByRole('listitem');
  expect(items).toHaveLength(2);

  const [first, second] = items as [HTMLElement, HTMLElement];
  expect(within(first).getByRole('heading', { name: 'Memórias Póstumas de Brás Cubas' })).toBeTruthy();
  expect(within(first).getByText('Machado de Assis')).toBeTruthy();
  expect(within(first).getByText('Etapa 2 de 4 · capítulos 41 a 80 · discussão em 20 de dezembro')).toBeTruthy();
  expect(within(first).getByRole('link', { name: 'Abrir a leitura' }).getAttribute('href')).toBe(
    '/clubs/classicos-de-domingo/readings/memorias-postumas',
  );

  expect(within(second).getByRole('heading', { name: 'Úrsula' })).toBeTruthy();
  expect(within(second).getByText('Começa em 4 de janeiro · páginas 1 a 96')).toBeTruthy();
  expect(within(second).getByRole('link', { name: 'Abrir a leitura' }).getAttribute('href')).toBe(
    '/clubs/classicos-de-domingo/readings/ursula',
  );
  expect(screen.queryByRole('link', { name: 'Nova leitura' })).toBeNull();
});

test('a manager sees "Nova leitura"', () => {
  renderSection(currentReadings({ canManage: true }));
  expect(screen.getByRole('link', { name: 'Nova leitura' }).getAttribute('href')).toBe(
    '/clubs/classicos-de-domingo/readings/new',
  );
});

test('with no reading, a manager sees only "Nova leitura"', () => {
  renderSection({ canManage: true, readings: [] });
  expect(screen.getByRole('link', { name: 'Nova leitura' })).toBeTruthy();
  expect(screen.queryByRole('listitem')).toBeNull();
});

test('with no reading, anyone else sees nothing', () => {
  const { container } = renderSection({ canManage: false, readings: [] });
  expect(container.textContent).toBe('');
});

test('the club page puts "Lendo agora" above "Sobre o clube", and leaves it out without a list', () => {
  const club: ClubViewDTO = completeDraftView({ status: 'published', slug: 'classicos-de-domingo' });
  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubPage club={club} currentReadings={currentReadings()} />
    </NextIntlClientProvider>,
  );

  const reading = screen.getByRole('heading', { name: 'Lendo agora' });
  const about = screen.getByRole('heading', { name: 'Sobre o clube' });
  expect(reading.compareDocumentPosition(about) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  unmount();

  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubPage club={club} currentReadings={null} />
    </NextIntlClientProvider>,
  );
  expect(screen.queryByRole('heading', { name: 'Lendo agora' })).toBeNull();
});
