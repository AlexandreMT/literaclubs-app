import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { expect, test } from 'vitest';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ClubStepRail } from '../../components/club-step-rail.component';

test('steps up to the furthest one are links, later ones are disabled', () => {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubStepRail current="audience" furthestStep="meetings" />
    </NextIntlClientProvider>,
  );

  const rail = screen.getByRole('navigation', { name: 'Passos' });
  expect(rail).toBeTruthy();
  expect(screen.getByRole('link', { name: /Identidade/ }).getAttribute('href')).toBe('/clubs/new?step=identity');
  expect(screen.getByRole('link', { name: /Para quem/ }).getAttribute('aria-current')).toBe('step');
  expect(screen.getByRole('link', { name: /Encontros/ }).getAttribute('href')).toBe('/clubs/new?step=meetings');
  expect(screen.queryByRole('link', { name: /Quem entra/ })).toBeNull();
  expect(screen.getByText('Quem entra').closest('[aria-disabled="true"]')).toBeTruthy();
  expect(screen.queryByRole('link', { name: /Revisar e publicar/ })).toBeNull();
  expect(screen.getByText('Passo 2 de 4 · Para quem')).toBeTruthy();
});
