import { Activity, useState, type ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { ActionResult } from '../../data/library.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { RemoveBookDialog } from '../../components/remove-book-dialog.component';

const { removeBookAction, router, toast } = vi.hoisted(() => ({
  removeBookAction: vi.fn<(bookId: string) => Promise<ActionResult<null>>>(),
  router: { refresh: vi.fn<() => void>() },
  toast: vi.fn<(message: string) => void>(),
}));

vi.mock('@/modules/library/data/library.actions', () => ({ removeBookAction }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  removeBookAction.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

function ControlledHost({
  bookId = 'book-6',
  title = 'Dom Casmurro',
  readingsCount,
  quotesCount,
}: {
  bookId?: string;
  title?: string;
  readingsCount?: number;
  quotesCount?: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Remover da biblioteca
      </button>
      <RemoveBookDialog
        bookId={bookId}
        title={title}
        open={open}
        onOpenChange={setOpen}
        readingsCount={readingsCount}
        quotesCount={quotesCount}
      />
    </>
  );
}

function renderDialog(props?: { readingsCount?: number; quotesCount?: number }) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ControlledHost {...props} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const alertDialog = () => screen.getByRole('alertdialog', { name: 'Remover Dom Casmurro?' });

test('remove asks for confirmation and calls removeBookAction once', async () => {
  let resolveAction!: (value: ActionResult<null>) => void;
  removeBookAction.mockReturnValue(
    new Promise((resolve) => {
      resolveAction = resolve;
    }),
  );

  const user = renderDialog({ readingsCount: 2, quotesCount: 3 });
  await user.click(screen.getByRole('button', { name: 'Remover da biblioteca' }));

  const dialog = alertDialog();
  expect(
    within(dialog).getByText(
      'Saem junto as 2 leituras, com as notas e as observações de cada uma, e as 3 citações. Isso não tem volta.',
    ),
  ).toBeTruthy();

  const submitButton = within(dialog).getByRole('button', { name: 'Remover' });
  await user.click(submitButton);
  await user.click(within(dialog).getByRole('button', { name: 'Removendo…' }));

  expect(removeBookAction).toHaveBeenCalledTimes(1);
  expect(removeBookAction).toHaveBeenCalledWith('book-6');
  expect(within(dialog).getByRole('button', { name: 'Removendo…' }).hasAttribute('disabled')).toBe(true);
  expect(within(dialog).getByRole('button', { name: 'Cancelar' }).hasAttribute('disabled')).toBe(true);

  resolveAction({ ok: true, data: null });

  await vi.waitFor(() => {
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
  expect(toast).toHaveBeenCalledWith('Dom Casmurro saiu da sua biblioteca.');
  expect(router.refresh).toHaveBeenCalledTimes(1);
});

test('the dialog resets after success (kept-mounted page)', async () => {
  removeBookAction
    .mockResolvedValueOnce({ ok: false, errors: ['BOOK_NOT_FOUND'] })
    .mockResolvedValueOnce({ ok: true, data: null });

  const view = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <ControlledHost />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view('visible'));
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Remover da biblioteca' }));
  await user.click(within(alertDialog()).getByRole('button', { name: 'Remover' }));

  expect(await within(alertDialog()).findByText(ptBR.errors.BOOK_NOT_FOUND)).toBeTruthy();
  expect(router.refresh).not.toHaveBeenCalled();

  await user.click(within(alertDialog()).getByRole('button', { name: 'Remover' }));
  await vi.waitFor(() => {
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  rerender(view('hidden'));
  rerender(view('visible'));

  await user.click(screen.getByRole('button', { name: 'Remover da biblioteca' }));
  const reopened = alertDialog();
  expect(within(reopened).queryByText(ptBR.errors.BOOK_NOT_FOUND)).toBeNull();
  expect(within(reopened).getByRole('button', { name: 'Remover' }).hasAttribute('disabled')).toBe(false);
});

test('leaving a kept-mounted page while open with an error closes and resets the dialog', async () => {
  removeBookAction.mockResolvedValue({ ok: false, errors: ['BOOK_NOT_FOUND'] });

  const view = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <ControlledHost />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view('visible'));
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Remover da biblioteca' }));
  await user.click(within(alertDialog()).getByRole('button', { name: 'Remover' }));
  expect(await within(alertDialog()).findByText(ptBR.errors.BOOK_NOT_FOUND)).toBeTruthy();

  rerender(view('hidden'));
  rerender(view('visible'));

  expect(screen.queryByRole('alertdialog')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Remover da biblioteca' }));
  expect(within(alertDialog()).queryByText(ptBR.errors.BOOK_NOT_FOUND)).toBeNull();
});

test('an in-flight removeBookAction settling after <Activity> hide does not leak errors, toast, refresh, or unlock a newer submit', async () => {
  let resolveFirst!: (value: ActionResult<null>) => void;
  let resolveSecond!: (value: ActionResult<null>) => void;
  removeBookAction
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveFirst = resolve;
      }),
    )
    .mockReturnValueOnce(
      new Promise((resolve) => {
        resolveSecond = resolve;
      }),
    );

  const view = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <ControlledHost />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view('visible'));
  const user = userEvent.setup();

  // Start first removal, then navigate away (<Activity mode="hidden">) while still pending.
  await user.click(screen.getByRole('button', { name: 'Remover da biblioteca' }));
  await user.click(within(alertDialog()).getByRole('button', { name: 'Remover' }));
  expect(within(alertDialog()).getByRole('button', { name: 'Removendo…' }).hasAttribute('disabled')).toBe(true);

  rerender(view('hidden'));
  rerender(view('visible'));

  // Reopen and start a second removal while the first promise is still unresolved.
  await user.click(screen.getByRole('button', { name: 'Remover da biblioteca' }));
  expect(within(alertDialog()).queryByText(ptBR.errors.BOOK_NOT_FOUND)).toBeNull();
  await user.click(within(alertDialog()).getByRole('button', { name: 'Remover' }));
  expect(removeBookAction).toHaveBeenCalledTimes(2);

  // First promise settles with an error: must be ignored completely (no error text, no re-enabling).
  await act(async () => {
    resolveFirst({ ok: false, errors: ['BOOK_NOT_FOUND'] });
  });
  expect(within(alertDialog()).queryByText(ptBR.errors.BOOK_NOT_FOUND)).toBeNull();
  expect(within(alertDialog()).getByRole('button', { name: 'Removendo…' }).hasAttribute('disabled')).toBe(true);

  // A hide while the second promise is still pending, then the second promise settles: must not toast/refresh.
  rerender(view('hidden'));
  await act(async () => {
    resolveSecond({ ok: true, data: null });
  });
  expect(toast).not.toHaveBeenCalled();
  expect(router.refresh).not.toHaveBeenCalled();
});
