import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import ptBR from '../../../../../../messages/pt-BR.json';
import { LocaleSwitcher } from '../../locale-switcher.component';

const refresh = vi.hoisted(() => vi.fn());
const setLocale = vi.hoisted(() => vi.fn());
const toastError = vi.hoisted(() => vi.fn());

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@/i18n/locale.actions', () => ({ setLocale }));
vi.mock('sonner', () => ({ toast: { error: toastError } }));

beforeEach(() => {
  refresh.mockReset();
  setLocale.mockReset();
  toastError.mockReset();
});

function renderSwitcher(showLabel?: boolean) {
  return render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <LocaleSwitcher showLabel={showLabel} />
    </NextIntlClientProvider>,
  );
}

test('shows the current language label and opens all three supported languages', () => {
  renderSwitcher();

  const trigger = screen.getByRole('button', { name: 'Idioma: Português (Brasil)' });
  expect(trigger.querySelector('span')?.className).toContain('hidden sm:inline');

  fireEvent.pointerDown(trigger);
  fireEvent.click(trigger);

  expect(screen.getByRole('menuitemcheckbox', { name: 'Português (Brasil)' })).toBeTruthy();
  expect(screen.getByRole('menuitemcheckbox', { name: 'English' })).toBeTruthy();
  expect(screen.getByRole('menuitemcheckbox', { name: 'Español' })).toBeTruthy();
});

test('showLabel keeps the current language text visible on mobile viewports', () => {
  renderSwitcher(true);

  const trigger = screen.getByRole('button', { name: 'Idioma: Português (Brasil)' });
  expect(trigger.querySelector('span')?.className ?? '').not.toContain('hidden');
});

test('refreshes the router when setLocale succeeds', async () => {
  setLocale.mockResolvedValue({ ok: true });
  renderSwitcher();

  const trigger = screen.getByRole('button', { name: 'Idioma: Português (Brasil)' });
  fireEvent.pointerDown(trigger);
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'English' }));

  await waitFor(() => {
    expect(setLocale).toHaveBeenCalledWith('en');
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(toastError).not.toHaveBeenCalled();
  });
});

test('shows a translated toast and does not refresh when setLocale fails', async () => {
  setLocale.mockResolvedValue({ ok: false, errors: ['DEFAULT_API_ERROR'] });
  renderSwitcher();

  const trigger = screen.getByRole('button', { name: 'Idioma: Português (Brasil)' });
  fireEvent.pointerDown(trigger);
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('menuitemcheckbox', { name: 'Español' }));

  await waitFor(() => {
    expect(setLocale).toHaveBeenCalledWith('es');
    expect(toastError).toHaveBeenCalledWith(ptBR.errors.DEFAULT_API_ERROR);
    expect(refresh).not.toHaveBeenCalled();
  });
});
