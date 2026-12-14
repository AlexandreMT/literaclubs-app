import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { expect, test, vi } from 'vitest';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ClubPublished } from '../../components/club-published.component';

function renderPublished() {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubPublished name="Sertões e Veredas" slug="sertoes-e-veredas" />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

test('announces the club and links to its page', () => {
  renderPublished();
  expect(screen.getByRole('heading', { level: 1, name: 'Sertões e Veredas está aberto' })).toBeTruthy();
  // Search does not index clubs yet: the lead makes no search claim.
  expect(screen.getByText('Agora falta gente e o primeiro livro.')).toBeTruthy();
  expect(screen.queryByText(/busca/)).toBeNull();
  expect(screen.getByRole('link', { name: 'Ir para o clube' }).getAttribute('href')).toBe('/clubs/sertoes-e-veredas');
  expect((screen.getByRole('textbox', { name: 'Link do clube' }) as HTMLInputElement).value).toBe(
    'literaclubs.com/clubs/sertoes-e-veredas',
  );
});

test('Copiar puts the club link on the clipboard', async () => {
  const user = renderPublished();
  const writeText = vi.spyOn(navigator.clipboard, 'writeText');

  await user.click(screen.getByRole('button', { name: 'Copiar' }));

  expect(writeText).toHaveBeenCalledWith('literaclubs.com/clubs/sertoes-e-veredas');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Copiado' })).toBeTruthy());
});

test('the two next steps are visible but disabled, marked em breve', () => {
  renderPublished();
  const firstReading = screen.getByRole('button', { name: /Escolher a primeira leitura/ }) as HTMLButtonElement;
  const invite = screen.getByRole('button', { name: /Convidar pessoas/ }) as HTMLButtonElement;
  expect(firstReading.disabled).toBe(true);
  expect(invite.disabled).toBe(true);
  expect(firstReading.textContent).toContain('Em breve');
  expect(invite.textContent).toContain('Em breve');
});
