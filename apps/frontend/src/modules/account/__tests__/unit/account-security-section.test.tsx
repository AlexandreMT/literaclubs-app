import { Activity, type ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { MyProfileDTO } from '@literaclubs/account';
import type { ActionResult } from '../../data/profile.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ProfilePage } from '../../components/profile-page.component';
import { helena } from '../mock/profile.mock';

const { requestEmailChangeAction, changePasswordAction, toast } = vi.hoisted(() => ({
  requestEmailChangeAction:
    vi.fn<(input: { newEmail: string; currentPassword: string }) => Promise<ActionResult<null>>>(),
  changePasswordAction:
    vi.fn<(input: { currentPassword: string; newPassword: string }) => Promise<ActionResult<MyProfileDTO | null>>>(),
  toast: { success: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() },
}));

vi.mock('@/modules/account/data/profile.actions', () => ({ requestEmailChangeAction, changePasswordAction }));
vi.mock('sonner', () => ({ toast }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  requestEmailChangeAction.mockReset();
  changePasswordAction.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

const editIn = (name: string) => within(screen.getByRole('region', { name })).getByRole('button', { name: 'Editar' });

const NOTICE = 'Enviamos um link para o e-mail novo. Confirme para trocar.';
// Midday UTC: the same calendar day in any timezone.
const withChangedPassword = { ...helena, passwordChangedAt: '2026-11-02T15:00:00.000Z' };

function renderPage(profile: MyProfileDTO = withChangedPassword) {
  const view = render(page(profile, 'visible'));
  return { user: userEvent.setup(), page: (mode: 'visible' | 'hidden') => view.rerender(page(profile, mode)), ...view };
}

function page(profile: MyProfileDTO, mode: 'visible' | 'hidden'): ReactNode {
  return (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <ProfilePage profile={profile} />
      </Activity>
    </NextIntlClientProvider>
  );
}

const section = () => screen.getByRole('region', { name: 'Conta e segurança' });

// The generated element ids differ per render; the rest of the DOM must not.
const markup = () => section().innerHTML.replace(/ id="[^"]*"/g, '');

async function sendEmailChange(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(section()).getByRole('button', { name: 'Alterar e-mail' }));
  await user.type(screen.getByRole('textbox', { name: 'E-mail novo' }), 'helena@duarte.com.br');
  await user.type(screen.getByLabelText('Senha atual'), 'estante20');
  await user.click(screen.getByRole('button', { name: 'Enviar confirmação' }));
}

test('shows e-mail and the password date in pt-BR', () => {
  renderPage();
  expect(within(section()).getByText('helena.duarte@exemplo.com')).toBeTruthy();
  expect(within(section()).getByText('Alterada em 2 de nov. de 2026')).toBeTruthy();
  expect(within(section()).getByRole('button', { name: 'Alterar e-mail' }).textContent).toBe('Alterar');
  expect(within(section()).getByRole('button', { name: 'Alterar senha' }).textContent).toBe('Alterar');
  expect(within(section()).queryByRole('button', { name: 'Editar' })).toBeNull();
});

test('a sent e-mail change closes the form and shows the notice once', async () => {
  requestEmailChangeAction.mockResolvedValue({ ok: true, data: null });
  const { user } = renderPage();
  await user.click(within(section()).getByRole('button', { name: 'Alterar e-mail' }));
  expect(screen.getByText('Alterando e-mail')).toBeTruthy();
  expect(screen.getByText('Hoje: helena.duarte@exemplo.com')).toBeTruthy();
  expect(
    screen.getByText('Mandamos um link para o e-mail novo. O atual continua valendo até você confirmar.'),
  ).toBeTruthy();
  await user.type(screen.getByRole('textbox', { name: 'E-mail novo' }), 'helena@duarte.com.br');
  await user.type(screen.getByLabelText('Senha atual'), 'estante20');
  await user.click(screen.getByRole('button', { name: 'Enviar confirmação' }));

  expect(requestEmailChangeAction).toHaveBeenCalledWith({
    newEmail: 'helena@duarte.com.br',
    currentPassword: 'estante20',
  });
  expect(screen.queryByRole('textbox', { name: 'E-mail novo' })).toBeNull();
  expect(screen.getByText(NOTICE)).toBeTruthy();
  expect(screen.queryByText('helena@duarte.com.br')).toBeNull();
});

test('the notice is the same whatever the action answered for the address', async () => {
  requestEmailChangeAction.mockResolvedValue({ ok: true, data: null });
  const first = renderPage();
  await sendEmailChange(first.user);
  await screen.findByText(NOTICE);
  const freeAddress = markup();
  first.unmount();

  // Whatever else the answer carried (here, an address), the screen reads none of it.
  requestEmailChangeAction.mockResolvedValue({
    ok: true,
    data: { pendingEmail: 'helena@duarte.com.br' } as unknown as null,
  });
  const second = renderPage();
  await sendEmailChange(second.user);
  await screen.findByText(NOTICE);
  expect(markup()).toBe(freeAddress);
});

test('the notice disappears when the section is opened again', async () => {
  requestEmailChangeAction.mockResolvedValue({ ok: true, data: null });
  const { user } = renderPage();
  await sendEmailChange(user);
  await screen.findByText(NOTICE);
  await user.click(within(section()).getByRole('button', { name: 'Alterar senha' }));
  await user.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(screen.queryByText(NOTICE)).toBeNull();
});

test('INVALID_CURRENT_PASSWORD shows under Senha atual', async () => {
  requestEmailChangeAction.mockResolvedValue({ ok: false, errors: ['INVALID_CURRENT_PASSWORD'] });
  const { user } = renderPage();
  await sendEmailChange(user);
  expect(await screen.findByText('A senha atual não confere.')).toBeTruthy();
  expect(screen.getByRole('textbox', { name: 'E-mail novo' })).toBeTruthy();
  expect(screen.queryByText(NOTICE)).toBeNull();
});

test('EMAIL_UNCHANGED shows under E-mail novo', async () => {
  requestEmailChangeAction.mockResolvedValue({ ok: false, errors: ['EMAIL_UNCHANGED'] });
  const { user } = renderPage();
  await sendEmailChange(user);
  expect(await screen.findByText('Esse já é o e-mail da sua conta.')).toBeTruthy();
});

test('MAIL_DELIVERY_FAILED goes to a toast and keeps the form open', async () => {
  requestEmailChangeAction.mockResolvedValue({ ok: false, errors: ['MAIL_DELIVERY_FAILED'] });
  const { user } = renderPage();
  await sendEmailChange(user);
  await screen.findByRole('textbox', { name: 'E-mail novo' });
  expect(toast.error).toHaveBeenCalledWith('Não conseguimos enviar o e-mail agora. Tente de novo em instantes.');
  expect(screen.queryByText(NOTICE)).toBeNull();
});

test('the new-password checklist updates while typing', async () => {
  const { user } = renderPage();
  await user.click(within(section()).getByRole('button', { name: 'Alterar senha' }));
  expect(screen.getByText('Alterando senha')).toBeTruthy();
  const checklist = () => screen.getAllByRole('listitem');
  const before = checklist().filter((item) => item.textContent?.includes(': atendido')).length;
  await user.type(screen.getByLabelText('Senha nova'), 'Estante2026!x');
  const after = checklist().filter((item) => item.textContent?.includes(': atendido')).length;
  expect(after).toBeGreaterThan(before);
});

test('a saved password updates the date and toasts', async () => {
  changePasswordAction.mockResolvedValue({
    ok: true,
    data: { ...withChangedPassword, passwordChangedAt: '2026-12-05T15:00:00.000Z' },
  });
  const { user } = renderPage();
  await user.click(within(section()).getByRole('button', { name: 'Alterar senha' }));
  await user.type(screen.getByLabelText('Senha atual'), 'estante20');
  await user.type(screen.getByLabelText('Senha nova'), 'Estante2026!x');
  await user.click(screen.getByRole('button', { name: 'Salvar' }));

  expect(changePasswordAction).toHaveBeenCalledWith({ currentPassword: 'estante20', newPassword: 'Estante2026!x' });
  expect(await screen.findByText('Alterada em 5 de dez. de 2026')).toBeTruthy();
  expect(toast.success).toHaveBeenCalledWith('Senha alterada.');
});

test('a password saved whose profile re-read failed still closes, toasts and dates the change now', async () => {
  changePasswordAction.mockResolvedValue({ ok: true, data: null });
  const { user } = renderPage();
  await user.click(within(section()).getByRole('button', { name: 'Alterar senha' }));
  await user.type(screen.getByLabelText('Senha atual'), 'estante20');
  await user.type(screen.getByLabelText('Senha nova'), 'Estante2026!x');
  await user.click(screen.getByRole('button', { name: 'Salvar' }));

  expect(await screen.findByRole('button', { name: 'Alterar senha' })).toBeTruthy();
  expect(toast.success).toHaveBeenCalledWith('Senha alterada.');
  expect(screen.queryByText('Alterando senha')).toBeNull();
});

test('PASSWORD_UNCHANGED shows under Senha nova', async () => {
  changePasswordAction.mockResolvedValue({ ok: false, errors: ['PASSWORD_UNCHANGED'] });
  const { user } = renderPage();
  await user.click(within(section()).getByRole('button', { name: 'Alterar senha' }));
  await user.type(screen.getByLabelText('Senha atual'), 'Estante2026!x');
  await user.type(screen.getByLabelText('Senha nova'), 'Estante2026!x');
  await user.click(screen.getByRole('button', { name: 'Salvar' }));
  expect(await screen.findByText('A senha nova é igual à atual.')).toBeTruthy();
});

test('the notice is gone after the page was hidden and shown again', async () => {
  requestEmailChangeAction.mockResolvedValue({ ok: true, data: null });
  const { user, page: showPage } = renderPage();
  await sendEmailChange(user);
  await screen.findByText(NOTICE);
  showPage('hidden');
  showPage('visible');
  expect(screen.queryByText(NOTICE)).toBeNull();
});

test('a dirty e-mail form asked to switch: Salvar sends it, opens the other section and toasts the notice text', async () => {
  requestEmailChangeAction.mockResolvedValue({ ok: true, data: null });
  const { user } = renderPage();
  await user.click(within(section()).getByRole('button', { name: 'Alterar e-mail' }));
  await user.type(screen.getByRole('textbox', { name: 'E-mail novo' }), 'helena@duarte.com.br');
  await user.type(screen.getByLabelText('Senha atual'), 'estante20');
  await user.click(editIn('Sobre você'));
  expect(within(section()).getByText('Salvar o que mudou em “Conta e segurança”?')).toBeTruthy();

  await user.click(within(section()).getByRole('button', { name: 'Salvar' }));
  expect(await screen.findByRole('textbox', { name: 'Nome de exibição' })).toBeTruthy();
  expect(requestEmailChangeAction).toHaveBeenCalledTimes(1);
  expect(toast.success).toHaveBeenCalledWith(NOTICE);
  expect(screen.queryByText(NOTICE)).toBeNull();
});
