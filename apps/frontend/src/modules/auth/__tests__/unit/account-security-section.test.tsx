import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { MyProfileDTO } from '@literaclubs/auth';
import type { ActionResult } from '../../data/profile.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { AccountSecuritySection } from '../../components/account-security-section.component';
import type { ProfileSectionId } from '../../components/profile-page.component';
import { helena } from '../mock/profile.mock';

const { requestEmailChangeAction, changePasswordAction, toast } = vi.hoisted(() => ({
  requestEmailChangeAction:
    vi.fn<(input: { newEmail: string; currentPassword: string }) => Promise<ActionResult<null>>>(),
  changePasswordAction:
    vi.fn<(input: { currentPassword: string; newPassword: string }) => Promise<ActionResult<MyProfileDTO>>>(),
  toast: { success: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() },
}));

vi.mock('@/modules/auth/data/profile.actions', () => ({ requestEmailChangeAction, changePasswordAction }));
vi.mock('sonner', () => ({ toast }));

beforeEach(() => {
  requestEmailChangeAction.mockReset();
  changePasswordAction.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

const NOTICE = 'Enviamos um link para o e-mail novo. Confirme para trocar.';
// Midday UTC: the same calendar day in any timezone.
const withChangedPassword = { ...helena, passwordChangedAt: '2026-11-02T15:00:00.000Z' };

/** A tiny stand-in for the page: owns the open section, the one-shot notice and the profile. */
function Harness({ initial = withChangedPassword }: { initial?: MyProfileDTO }) {
  const [profile, setProfile] = useState(initial);
  const [openSection, setOpenSection] = useState<ProfileSectionId | null>(null);
  const [emailChangeSent, setEmailChangeSent] = useState(false);
  return (
    <AccountSecuritySection
      profile={profile}
      openSection={openSection}
      pendingTarget={null}
      emailChangeSent={emailChangeSent}
      onOpen={(id) => {
        setEmailChangeSent(false);
        setOpenSection(id);
      }}
      onClose={() => setOpenSection(null)}
      onDirtyChange={vi.fn()}
      onKeepEditing={vi.fn()}
      onEmailChangeSent={() => {
        setOpenSection(null);
        setEmailChangeSent(true);
      }}
      onSaved={(saved, section) => {
        setProfile(saved);
        setOpenSection(null);
        toast.success(`“${section}” salvo.`);
      }}
    />
  );
}

function renderSection(initial?: MyProfileDTO) {
  const view = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Harness initial={initial} />
    </NextIntlClientProvider>,
  );
  return { user: userEvent.setup(), ...view };
}

const section = () => screen.getByRole('region', { name: 'Conta e segurança' });

// The generated element ids differ per render; the rest of the DOM must not.
const markup = () => section().innerHTML.replace(/ id="[^"]*"/g, '');

async function sendEmailChange(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(section()).getAllByRole('button', { name: 'Alterar' })[0]);
  await user.type(screen.getByRole('textbox', { name: 'E-mail novo' }), 'helena@duarte.com.br');
  await user.type(screen.getByLabelText('Senha atual'), 'estante20');
  await user.click(screen.getByRole('button', { name: 'Enviar confirmação' }));
}

test('shows e-mail and the password date in pt-BR', () => {
  renderSection();
  expect(within(section()).getByText('helena.duarte@exemplo.com')).toBeTruthy();
  expect(within(section()).getByText('Alterada em 2 de nov. de 2026')).toBeTruthy();
  expect(within(section()).getAllByRole('button', { name: 'Alterar' })).toHaveLength(2);
  expect(within(section()).queryByRole('button', { name: 'Editar' })).toBeNull();
});

test('a sent e-mail change closes the form and shows the notice once', async () => {
  requestEmailChangeAction.mockResolvedValue({ ok: true, data: null });
  const { user } = renderSection();
  await user.click(within(section()).getAllByRole('button', { name: 'Alterar' })[0]);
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
  const first = renderSection();
  await sendEmailChange(first.user);
  await screen.findByText(NOTICE);
  const freeAddress = markup();
  first.unmount();

  requestEmailChangeAction.mockResolvedValue({ ok: true, data: null });
  const second = renderSection();
  await sendEmailChange(second.user);
  await screen.findByText(NOTICE);
  expect(markup()).toBe(freeAddress);
});

test('the notice disappears when the section is opened again', async () => {
  requestEmailChangeAction.mockResolvedValue({ ok: true, data: null });
  const { user } = renderSection();
  await sendEmailChange(user);
  await screen.findByText(NOTICE);
  await user.click(within(section()).getAllByRole('button', { name: 'Alterar' })[1]);
  await user.click(screen.getByRole('button', { name: 'Cancelar' }));
  expect(screen.queryByText(NOTICE)).toBeNull();
});

test('INVALID_CURRENT_PASSWORD shows under Senha atual', async () => {
  requestEmailChangeAction.mockResolvedValue({ ok: false, errors: ['INVALID_CURRENT_PASSWORD'] });
  const { user } = renderSection();
  await sendEmailChange(user);
  expect(await screen.findByText('A senha atual não confere.')).toBeTruthy();
  expect(screen.getByRole('textbox', { name: 'E-mail novo' })).toBeTruthy();
  expect(screen.queryByText(NOTICE)).toBeNull();
});

test('EMAIL_UNCHANGED shows under E-mail novo', async () => {
  requestEmailChangeAction.mockResolvedValue({ ok: false, errors: ['EMAIL_UNCHANGED'] });
  const { user } = renderSection();
  await sendEmailChange(user);
  expect(await screen.findByText('Esse já é o e-mail da sua conta.')).toBeTruthy();
});

test('MAIL_DELIVERY_FAILED goes to a toast and keeps the form open', async () => {
  requestEmailChangeAction.mockResolvedValue({ ok: false, errors: ['MAIL_DELIVERY_FAILED'] });
  const { user } = renderSection();
  await sendEmailChange(user);
  await screen.findByRole('textbox', { name: 'E-mail novo' });
  expect(toast.error).toHaveBeenCalledWith('Não conseguimos enviar o e-mail agora. Tente de novo em instantes.');
  expect(screen.queryByText(NOTICE)).toBeNull();
});

test('the new-password checklist updates while typing', async () => {
  const { user } = renderSection();
  await user.click(within(section()).getAllByRole('button', { name: 'Alterar' })[1]);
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
  const { user } = renderSection();
  await user.click(within(section()).getAllByRole('button', { name: 'Alterar' })[1]);
  await user.type(screen.getByLabelText('Senha atual'), 'estante20');
  await user.type(screen.getByLabelText('Senha nova'), 'Estante2026!x');
  await user.click(screen.getByRole('button', { name: 'Salvar' }));

  expect(changePasswordAction).toHaveBeenCalledWith({ currentPassword: 'estante20', newPassword: 'Estante2026!x' });
  expect(await screen.findByText('Alterada em 5 de dez. de 2026')).toBeTruthy();
  expect(toast.success).toHaveBeenCalledWith('“Senha” salvo.');
});

test('PASSWORD_UNCHANGED shows under Senha nova', async () => {
  changePasswordAction.mockResolvedValue({ ok: false, errors: ['PASSWORD_UNCHANGED'] });
  const { user } = renderSection();
  await user.click(within(section()).getAllByRole('button', { name: 'Alterar' })[1]);
  await user.type(screen.getByLabelText('Senha atual'), 'Estante2026!x');
  await user.type(screen.getByLabelText('Senha nova'), 'Estante2026!x');
  await user.click(screen.getByRole('button', { name: 'Salvar' }));
  expect(await screen.findByText('A senha nova é igual à atual.')).toBeTruthy();
});
