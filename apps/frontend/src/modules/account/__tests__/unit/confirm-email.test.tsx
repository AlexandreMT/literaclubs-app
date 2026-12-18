import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { ConfirmEmailChangeResult } from '../../data/profile.actions';
import ptBR from '../../../../../messages/pt-BR.json';
import { ConfirmEmail } from '../../components/confirm-email.component';

const { confirmEmailChangeAction } = vi.hoisted(() => ({
  confirmEmailChangeAction: vi.fn<(token: string) => Promise<ConfirmEmailChangeResult>>(),
}));

vi.mock('@/modules/account/data/profile.actions', () => ({ confirmEmailChangeAction }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  confirmEmailChangeAction.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

function renderConfirm(token: string | null = 'abc') {
  render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <ConfirmEmail token={token} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const confirmButton = () => screen.getByRole('button', { name: 'Confirmar e-mail' });

test('rendering does not call the action', () => {
  renderConfirm();

  expect(screen.getByRole('heading', { name: 'Confirmar e-mail novo' })).toBeTruthy();
  expect((confirmButton() as HTMLButtonElement).disabled).toBe(false);
  expect(confirmEmailChangeAction).not.toHaveBeenCalled();
});

test('confirming while signed in links to the profile', async () => {
  confirmEmailChangeAction.mockResolvedValue({ ok: true, signedIn: true });
  const user = renderConfirm('tok-1');

  await user.click(confirmButton());

  expect(confirmEmailChangeAction).toHaveBeenCalledExactlyOnceWith('tok-1');
  expect(await screen.findByText('E-mail confirmado.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Ir para o perfil' }).getAttribute('href')).toBe('/profile');
});

test('confirming signed out links to sign-in', async () => {
  confirmEmailChangeAction.mockResolvedValue({ ok: true, signedIn: false });
  const user = renderConfirm();

  await user.click(confirmButton());

  expect(await screen.findByText('E-mail confirmado.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Entrar' }).getAttribute('href')).toBe('/sign-in');
});

test('EMAIL_CHANGE_LINK_INVALID shows "Este link não vale mais" with a link to /profile', async () => {
  confirmEmailChangeAction.mockResolvedValue({ ok: false, errors: ['EMAIL_CHANGE_LINK_INVALID'] });
  const user = renderConfirm();

  await user.click(confirmButton());

  expect(await screen.findByRole('heading', { name: 'Este link não vale mais' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Ir para o perfil' }).getAttribute('href')).toBe('/profile');
  expect(screen.queryByRole('button', { name: 'Confirmar e-mail' })).toBeNull();
});

test('without a token shows the invalid state', () => {
  renderConfirm(null);

  expect(screen.getByRole('heading', { name: 'Este link não vale mais' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Confirmar e-mail' })).toBeNull();
  expect(confirmEmailChangeAction).not.toHaveBeenCalled();
});

test('EMAIL_ALREADY_IN_USE shows its message with a link to /profile', async () => {
  confirmEmailChangeAction.mockResolvedValue({ ok: false, errors: ['EMAIL_ALREADY_IN_USE'] });
  const user = renderConfirm();

  await user.click(confirmButton());

  expect(await screen.findByText('Este e-mail já tem uma conta.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Ir para o perfil' }).getAttribute('href')).toBe('/profile');
});

test('an unexpected error shows its message and keeps the button to try again', async () => {
  confirmEmailChangeAction.mockResolvedValue({ ok: false, errors: ['SOMETHING_ELSE'] });
  const user = renderConfirm();

  await user.click(confirmButton());

  expect(await screen.findByRole('alert')).toBeTruthy();
  expect((confirmButton() as HTMLButtonElement).disabled).toBe(false);
});
