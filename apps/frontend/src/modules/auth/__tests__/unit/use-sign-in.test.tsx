import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import ptBR from '../../../../../messages/pt-BR.json';
import { SignInForm } from '../../components/sign-in-form.component';
import { signInAction } from '../../data/auth.actions';

const { replace, toastSuccess, toastError } = vi.hoisted(() => ({
  replace: vi.fn<(href: string) => void>(),
  toastSuccess: vi.fn<(message: string) => void>(),
  toastError: vi.fn<(message: string) => void>(),
}));

vi.mock('../../data/auth.actions', () => ({
  signInAction: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
}));

vi.mock('sonner', () => ({
  toast: { success: toastSuccess, error: toastError },
}));

const mockSignInAction = vi.mocked(signInAction);

beforeEach(() => {
  replace.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
  mockSignInAction.mockReset();
});

async function submitCredentials() {
  render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <SignInForm />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('E-mail'), 'ana@exemplo.com');
  await user.type(screen.getByLabelText('Senha'), 'secret123');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
}

test.each(['/admin', '/admin/roles', '/'])('replaces the route with result.redirectTo (%s)', async (redirectTo) => {
  mockSignInAction.mockResolvedValue({ ok: true, redirectTo });

  await submitCredentials();

  await waitFor(() => {
    expect(replace).toHaveBeenCalledWith(redirectTo);
  });
  expect(toastSuccess).toHaveBeenCalledWith('Bem-vindo de volta!');
});

test('shows the inline credentials notice and does not navigate on INVALID_CREDENTIALS', async () => {
  mockSignInAction.mockResolvedValue({ ok: false, errors: ['INVALID_CREDENTIALS'] });

  await submitCredentials();

  expect(await screen.findByText('E-mail ou senha não conferem.')).toBeTruthy();
  expect(replace).not.toHaveBeenCalled();
});
