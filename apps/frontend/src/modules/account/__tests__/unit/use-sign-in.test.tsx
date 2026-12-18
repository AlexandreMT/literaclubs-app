import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import ptBR from '../../../../../messages/pt-BR.json';
import { SignInForm } from '../../components/sign-in-form.component';
import type { SignInSubmitAction } from '../../data/auth.actions';

const { replace, toastSuccess, toastError } = vi.hoisted(() => ({
  replace: vi.fn<(href: string) => void>(),
  toastSuccess: vi.fn<(message: string) => void>(),
  toastError: vi.fn<(message: string) => void>(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
}));

vi.mock('sonner', () => ({
  toast: { success: toastSuccess, error: toastError },
}));

// The form submits to the Server Action it is given (the app composes `signInAndResolveRouteAction`).
const mockSignInAction = vi.fn<SignInSubmitAction>();

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  replace.mockReset();
  toastSuccess.mockReset();
  toastError.mockReset();
  mockSignInAction.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

async function submitCredentials() {
  render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <SignInForm signInAction={mockSignInAction} />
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
  expect(mockSignInAction).toHaveBeenCalledWith({ email: 'ana@exemplo.com', password: 'secret123', rememberMe: true });
});

test('shows the inline credentials notice and does not navigate on INVALID_CREDENTIALS', async () => {
  mockSignInAction.mockResolvedValue({ ok: false, errors: ['INVALID_CREDENTIALS'] });

  await submitCredentials();

  expect(await screen.findByText('E-mail ou senha não conferem.')).toBeTruthy();
  expect(replace).not.toHaveBeenCalled();
});
