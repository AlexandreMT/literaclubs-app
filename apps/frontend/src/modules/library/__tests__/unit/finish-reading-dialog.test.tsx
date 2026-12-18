import { Activity, useState, type ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { DisplayedShelf, LibraryChangeDTO, LibraryUndoValue, ReadingStatus } from '@literaclubs/library';
import type { ActionResult } from '../../data/library.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { FinishReadingDialog } from '../../components/finish-reading-dialog.component';

type ToastAction = {
  label: string;
  onClick: () => void;
};

type ToastOptions = {
  action?: ToastAction;
};

const { changeStatusAction, markReadAction, undoAction, router, toast, toastError } = vi.hoisted(() => {
  const error = vi.fn<(message: string) => void>();
  const fn = Object.assign(vi.fn<(message: string, options?: ToastOptions) => void>(), { error });
  return {
    changeStatusAction:
      vi.fn<
        (
          readingId: string,
          body: { status: `${ReadingStatus}`; finishedOn?: string },
        ) => Promise<ActionResult<LibraryChangeDTO>>
      >(),
    markReadAction:
      vi.fn<(bookId: string, body?: { finishedOn?: string }) => Promise<ActionResult<LibraryChangeDTO>>>(),
    undoAction: vi.fn<(bookId: string, undo: LibraryUndoValue) => Promise<ActionResult<LibraryChangeDTO>>>(),
    router: { refresh: vi.fn<() => void>() },
    toast: fn,
    toastError: error,
  };
});

vi.mock('@/modules/library/data/library.actions', () => ({
  changeStatusAction,
  markReadAction,
  undoAction,
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  changeStatusAction.mockReset();
  markReadAction.mockReset();
  undoAction.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
  toastError.mockReset();
  vi.useFakeTimers({ toFake: ['Date'] });
  // Simulate 23:30 local time (Dec 7) when UTC is already Dec 8.
  vi.setSystemTime(new Date(2026, 11, 7, 23, 30, 0));
});

afterEach(() => {
  document.documentElement.lang = '';
  vi.useRealTimers();
});

function ControlledHost({
  bookId = 'book-1',
  title = 'Torto Arado',
  openReadingId,
}: {
  bookId?: string;
  title?: string;
  openReadingId?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Lido…
      </button>
      <FinishReadingDialog
        bookId={bookId}
        title={title}
        openReadingId={openReadingId}
        open={open}
        onOpenChange={setOpen}
      />
    </>
  );
}

function renderDialog(props?: { bookId?: string; title?: string; openReadingId?: string }) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ControlledHost {...props} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const dialog = () => screen.getByRole('dialog');

test('Terminei sends today as finishedOn by default and omits resenha/troca', async () => {
  const undoPayload: LibraryUndoValue = {
    kind: 'restore_reading',
    readingId: 'reading-1',
    status: 'reading' as ReadingStatus,
    progress: { kind: 'page', value: 182 },
    finishedOn: null,
  };
  let resolveAction!: (value: ActionResult<LibraryChangeDTO>) => void;
  changeStatusAction.mockReturnValue(
    new Promise((resolve) => {
      resolveAction = resolve;
    }),
  );

  const user = renderDialog({ openReadingId: 'reading-1' });
  await user.click(screen.getByRole('button', { name: 'Lido…' }));

  const dlg = dialog();
  expect(within(dlg).getByText('Mover para Lidos', { selector: 'p' })).toBeTruthy();
  expect(within(dlg).getByRole('heading', { name: 'Você terminou Torto Arado' })).toBeTruthy();

  const dateInput = within(dlg).getByLabelText('Terminei em') as HTMLInputElement;
  expect(dateInput.value).toBe('07/12/2026');
  expect(within(dlg).queryByText(/resenha/i)).toBeNull();
  expect(within(dlg).queryByText(/troca/i)).toBeNull();

  const submitButton = within(dlg).getByRole('button', { name: 'Mover para Lidos' });
  await user.click(submitButton);
  await user.click(within(dlg).getByRole('button', { name: 'Movendo…' }));

  expect(changeStatusAction).toHaveBeenCalledTimes(1);
  expect(changeStatusAction).toHaveBeenCalledWith('reading-1', {
    status: 'finished',
    finishedOn: '2026-12-07',
  });
  expect(within(dlg).getByRole('button', { name: 'Movendo…' }).hasAttribute('disabled')).toBe(true);
  expect(within(dlg).getByRole('button', { name: 'Cancelar' }).hasAttribute('disabled')).toBe(true);

  resolveAction({
    ok: true,
    data: {
      bookId: 'book-1',
      displayedShelf: 'finished' as DisplayedShelf,
      undo: undoPayload,
    },
  });

  await vi.waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(toast).toHaveBeenCalledWith(
    'Torto Arado foi para Lidos.',
    expect.objectContaining({ action: expect.objectContaining({ label: 'Desfazer' }) }),
  );
  expect(router.refresh).toHaveBeenCalledTimes(1);

  undoAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'book-1', displayedShelf: 'reading' as DisplayedShelf, undo: null },
  });
  toast.mock.calls[0]?.[1]?.action?.onClick();
  await vi.waitFor(() => {
    expect(undoAction).toHaveBeenCalledWith('book-1', undoPayload);
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });
});

test('from a shelf without openReadingId, Terminei calls markReadAction and allows blank date', async () => {
  markReadAction.mockResolvedValue({
    ok: true,
    data: {
      bookId: 'book-3',
      displayedShelf: 'finished' as DisplayedShelf,
      undo: { kind: 'remove_reading', readingId: 'reading-9', shelf: 'to_read' } as LibraryUndoValue,
    },
  });

  const user = renderDialog({ bookId: 'book-3', title: 'Grande Sertão: Veredas' });
  await user.click(screen.getByRole('button', { name: 'Lido…' }));

  const dlg = dialog();
  const dateInput = within(dlg).getByLabelText('Terminei em');
  await user.clear(dateInput);
  await user.click(within(dlg).getByRole('button', { name: 'Mover para Lidos' }));

  await vi.waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(markReadAction).toHaveBeenCalledWith('book-3', {});
  expect(changeStatusAction).not.toHaveBeenCalled();
  expect(toast).toHaveBeenCalledWith(
    'Grande Sertão: Veredas foi para Lidos.',
    expect.objectContaining({ action: expect.objectContaining({ label: 'Desfazer' }) }),
  );
  expect(router.refresh).toHaveBeenCalledTimes(1);
});

test('when openReadingId is set, blank or invalid dates show inline errors without submitting', async () => {
  const user = renderDialog({ openReadingId: 'reading-1' });
  await user.click(screen.getByRole('button', { name: 'Lido…' }));

  const dlg = dialog();
  const dateInput = within(dlg).getByLabelText('Terminei em');
  await user.clear(dateInput);
  await user.click(within(dlg).getByRole('button', { name: 'Mover para Lidos' }));

  expect(within(dlg).getByText(ptBR.errors.READING_FINISH_DATE_REQUIRED)).toBeTruthy();
  expect(changeStatusAction).not.toHaveBeenCalled();

  await user.type(dateInput, '31/02/2026');
  await user.click(within(dlg).getByRole('button', { name: 'Mover para Lidos' }));

  expect(within(dlg).getByText(ptBR.errors.INVALID_PARTIAL_DATE)).toBeTruthy();
  expect(changeStatusAction).not.toHaveBeenCalled();

  await user.clear(dateInput);
  await user.type(dateInput, '01/01/2099');
  await user.click(within(dlg).getByRole('button', { name: 'Mover para Lidos' }));

  expect(within(dlg).getByText(ptBR.errors.READING_DATE_IN_FUTURE)).toBeTruthy();
  expect(changeStatusAction).not.toHaveBeenCalled();
});

test('supports month-year input and shows server errors inside the dialog', async () => {
  changeStatusAction
    .mockResolvedValueOnce({ ok: false, errors: ['READING_DATES_OUT_OF_ORDER'] })
    .mockResolvedValueOnce({
      ok: true,
      data: { bookId: 'book-1', displayedShelf: 'finished' as DisplayedShelf, undo: null },
    });

  const user = renderDialog({ openReadingId: 'reading-1' });
  await user.click(screen.getByRole('button', { name: 'Lido…' }));

  const dlg = dialog();
  const dateInput = within(dlg).getByLabelText('Terminei em');
  await user.clear(dateInput);
  await user.type(dateInput, '11/2026');
  await user.click(within(dlg).getByRole('button', { name: 'Mover para Lidos' }));

  expect(changeStatusAction).toHaveBeenCalledWith('reading-1', {
    status: 'finished',
    finishedOn: '2026-11',
  });
  expect(await within(dlg).findByText(ptBR.errors.READING_DATES_OUT_OF_ORDER)).toBeTruthy();
  expect(router.refresh).not.toHaveBeenCalled();

  await user.click(within(dlg).getByRole('button', { name: 'Mover para Lidos' }));
  await vi.waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

test('resets on close, Activity hide, and ignores stale in-flight resolution after hide', async () => {
  let resolveFirst!: (value: ActionResult<LibraryChangeDTO>) => void;
  let resolveSecond!: (value: ActionResult<LibraryChangeDTO>) => void;
  changeStatusAction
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
        <ControlledHost openReadingId="reading-1" />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view('visible'));
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Lido…' }));
  const dateInput = within(dialog()).getByLabelText('Terminei em') as HTMLInputElement;
  await user.clear(dateInput);
  await user.type(dateInput, '05/12/2026');
  await user.click(within(dialog()).getByRole('button', { name: 'Mover para Lidos' }));
  expect(within(dialog()).getByRole('button', { name: 'Movendo…' }).hasAttribute('disabled')).toBe(true);

  rerender(view('hidden'));
  rerender(view('visible'));

  // Dialog closed and date reset to today after Activity hide/re-show.
  expect(screen.queryByRole('dialog')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Lido…' }));
  expect((within(dialog()).getByLabelText('Terminei em') as HTMLInputElement).value).toBe('07/12/2026');

  await user.click(within(dialog()).getByRole('button', { name: 'Mover para Lidos' }));
  expect(changeStatusAction).toHaveBeenCalledTimes(2);

  // First promise settling late must be ignored completely.
  await act(async () => {
    resolveFirst({ ok: false, errors: ['READING_NOT_FOUND'] });
  });
  expect(within(dialog()).queryByText(ptBR.errors.READING_NOT_FOUND)).toBeNull();
  expect(within(dialog()).getByRole('button', { name: 'Movendo…' }).hasAttribute('disabled')).toBe(true);

  // Hiding before second promise settles must prevent toast and refresh.
  rerender(view('hidden'));
  await act(async () => {
    resolveSecond({
      ok: true,
      data: { bookId: 'book-1', displayedShelf: 'finished' as DisplayedShelf, undo: null },
    });
  });
  expect(toast).not.toHaveBeenCalled();
  expect(router.refresh).not.toHaveBeenCalled();
});
