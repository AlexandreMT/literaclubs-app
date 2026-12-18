import { Activity, type ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { DisplayedShelf, LibraryChangeDTO, LibraryUndoValue, ReadingStatus, Shelf } from '@literaclubs/library';
import type { ActionResult } from '../../data/library.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { BookMenu } from '../../components/book-menu.component';

type ToastAction = {
  label: string;
  onClick: () => void;
};

type ToastOptions = {
  action?: ToastAction;
};

const {
  moveToShelfAction,
  startReadingAction,
  markReadAction,
  changeStatusAction,
  removeBookAction,
  undoAction,
  router,
  toast,
  toastError,
} = vi.hoisted(() => {
  const error = vi.fn<(message: string) => void>();
  const fn = Object.assign(vi.fn<(message: string, options?: ToastOptions) => void>(), { error });
  return {
    moveToShelfAction: vi.fn<(bookId: string, shelf: `${Shelf}`) => Promise<ActionResult<LibraryChangeDTO>>>(),
    startReadingAction:
      vi.fn<
        (bookId: string, body: { startedOn: string; editionId?: string }) => Promise<ActionResult<LibraryChangeDTO>>
      >(),
    markReadAction:
      vi.fn<(bookId: string, body?: { finishedOn?: string }) => Promise<ActionResult<LibraryChangeDTO>>>(),
    changeStatusAction:
      vi.fn<
        (
          readingId: string,
          body: { status: `${ReadingStatus}`; finishedOn?: string },
        ) => Promise<ActionResult<LibraryChangeDTO>>
      >(),
    removeBookAction: vi.fn<(bookId: string) => Promise<ActionResult<null>>>(),
    undoAction: vi.fn<(bookId: string, undo: LibraryUndoValue) => Promise<ActionResult<LibraryChangeDTO>>>(),
    router: { refresh: vi.fn<() => void>() },
    toast: fn,
    toastError: error,
  };
});

vi.mock('@/modules/library/data/library.actions', () => ({
  moveToShelfAction,
  startReadingAction,
  markReadAction,
  changeStatusAction,
  removeBookAction,
  undoAction,
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  moveToShelfAction.mockReset();
  startReadingAction.mockReset();
  markReadAction.mockReset();
  changeStatusAction.mockReset();
  removeBookAction.mockReset();
  undoAction.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
  toastError.mockReset();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 23, 30, 0));
});

afterEach(() => {
  document.documentElement.lang = '';
  vi.useRealTimers();
});

function renderMenu(props?: {
  bookId?: string;
  displayedShelf?: `${DisplayedShelf}`;
  openReadingId?: string;
  title?: string;
}) {
  const displayedShelf = props?.displayedShelf ?? 'reading';
  const openReadingId =
    props && 'openReadingId' in props
      ? props.openReadingId
      : displayedShelf === 'reading' || displayedShelf === 'paused'
        ? 'reading-1'
        : undefined;

  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <BookMenu
        bookId={props?.bookId ?? 'book-1'}
        displayedShelf={displayedShelf}
        openReadingId={openReadingId}
        title={props?.title ?? 'Torto Arado'}
      />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

test.each<[DisplayedShelf, string[]]>([
  ['reading' as DisplayedShelf, ['Em pausa', 'Abandonei', 'Lido…', 'Remover da biblioteca']],
  ['paused' as DisplayedShelf, ['Retomar', 'Abandonei', 'Lido…', 'Remover da biblioteca']],
  ['to_read' as DisplayedShelf, ['Começar a ler', 'Desejados', 'Lido…', 'Remover da biblioteca']],
  ['wishlist' as DisplayedShelf, ['Começar a ler', 'A ler', 'Lido…', 'Remover da biblioteca']],
  ['finished' as DisplayedShelf, ['Ler de novo', 'A ler', 'Desejados', 'Remover da biblioteca']],
  ['abandoned' as DisplayedShelf, ['Ler de novo', 'A ler', 'Desejados', 'Remover da biblioteca']],
])('menu of %s', async (displayedShelf, expectedItems) => {
  const user = renderMenu({
    displayedShelf,
    openReadingId: displayedShelf === 'reading' || displayedShelf === 'paused' ? 'reading-1' : undefined,
  });

  await user.click(screen.getByRole('button', { name: 'Mais ações para Torto Arado' }));
  const items = await screen.findAllByRole('menuitem');
  expect(items.map((item) => item.textContent)).toEqual(expectedItems);

  expect(screen.queryByText(/Lista do ano/i)).toBeNull();
  expect(screen.queryByText(/Disponível p\/ troca|Disponível para troca/i)).toBeNull();
  expect(screen.queryByText(/à venda/i)).toBeNull();
});

test('Em pausa changes reading status, shows toast with Desfazer, and Desfazer posts the undo payload the action answered', async () => {
  const undoPayload: LibraryUndoValue = {
    kind: 'restore_reading',
    readingId: 'reading-1',
    status: 'reading' as ReadingStatus,
    progress: { kind: 'page', value: 182 },
    finishedOn: null,
  };
  changeStatusAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'book-1', displayedShelf: 'paused' as DisplayedShelf, undo: undoPayload },
  });
  undoAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'book-1', displayedShelf: 'reading' as DisplayedShelf, undo: null },
  });

  const user = renderMenu({ displayedShelf: 'reading', openReadingId: 'reading-1' });
  await user.click(screen.getByRole('button', { name: 'Mais ações para Torto Arado' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Em pausa' }));

  await vi.waitFor(() => {
    expect(changeStatusAction).toHaveBeenCalledWith('reading-1', { status: 'paused' });
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  expect(toast).toHaveBeenCalledWith(
    'Torto Arado foi para Em pausa.',
    expect.objectContaining({ action: expect.objectContaining({ label: 'Desfazer' }) }),
  );

  toast.mock.calls[0]?.[1]?.action?.onClick();
  await vi.waitFor(() => {
    expect(undoAction).toHaveBeenCalledWith('book-1', undoPayload);
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });
});

test('Retomar and Abandonei call changeStatusAction with reading and abandoned', async () => {
  changeStatusAction
    .mockResolvedValueOnce({
      ok: true,
      data: {
        bookId: 'book-1',
        displayedShelf: 'reading' as DisplayedShelf,
        undo: {
          kind: 'restore_reading',
          readingId: 'reading-1',
          status: 'paused' as ReadingStatus,
          progress: null,
          finishedOn: null,
        },
      },
    })
    .mockResolvedValueOnce({
      ok: true,
      data: {
        bookId: 'book-1',
        displayedShelf: 'abandoned' as DisplayedShelf,
        undo: {
          kind: 'restore_reading',
          readingId: 'reading-1',
          status: 'paused' as ReadingStatus,
          progress: null,
          finishedOn: null,
        },
      },
    });

  const user = renderMenu({ displayedShelf: 'paused', openReadingId: 'reading-1' });
  await user.click(screen.getByRole('button', { name: 'Mais ações para Torto Arado' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Retomar' }));

  await vi.waitFor(() => {
    expect(changeStatusAction).toHaveBeenCalledWith('reading-1', { status: 'reading' });
    expect(toast).toHaveBeenCalledWith('Torto Arado foi para Lendo.', expect.anything());
  });

  await user.click(screen.getByRole('button', { name: 'Mais ações para Torto Arado' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Abandonei' }));

  await vi.waitFor(() => {
    expect(changeStatusAction).toHaveBeenCalledWith('reading-1', { status: 'abandoned' });
    expect(toast).toHaveBeenCalledWith('Torto Arado foi para Abandonados.', expect.anything());
  });
});

test('Começar a ler and Ler de novo call startReadingAction with local today date', async () => {
  startReadingAction.mockResolvedValue({
    ok: true,
    data: {
      bookId: 'book-3',
      displayedShelf: 'reading' as DisplayedShelf,
      undo: { kind: 'remove_reading', readingId: 'reading-10', shelf: 'to_read' } as LibraryUndoValue,
    },
  });

  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <BookMenu bookId="book-3" displayedShelf="to_read" title="Grande Sertão: Veredas" />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Mais ações para Grande Sertão: Veredas' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Começar a ler' }));

  await vi.waitFor(() => {
    expect(startReadingAction).toHaveBeenCalledWith('book-3', { startedOn: '2026-12-07' });
    expect(toast).toHaveBeenCalledWith('Grande Sertão: Veredas foi para Lendo.', expect.anything());
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });
  unmount();

  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <BookMenu bookId="book-5" displayedShelf="finished" title="Úrsula" />
    </NextIntlClientProvider>,
  );

  await user.click(screen.getByRole('button', { name: 'Mais ações para Úrsula' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Ler de novo' }));

  await vi.waitFor(() => {
    expect(startReadingAction).toHaveBeenCalledWith('book-5', { startedOn: '2026-12-07' });
  });
});

test('A ler and Desejados call moveToShelfAction and show toast with shelf name', async () => {
  moveToShelfAction
    .mockResolvedValueOnce({
      ok: true,
      data: {
        bookId: 'book-3',
        displayedShelf: 'wishlist' as DisplayedShelf,
        undo: { kind: 'restore_shelf', shelf: 'to_read' } as LibraryUndoValue,
      },
    })
    .mockResolvedValueOnce({
      ok: true,
      data: {
        bookId: 'book-4',
        displayedShelf: 'to_read' as DisplayedShelf,
        undo: { kind: 'restore_shelf', shelf: 'wishlist' } as LibraryUndoValue,
      },
    });

  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <BookMenu bookId="book-3" displayedShelf="to_read" title="Grande Sertão: Veredas" />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Mais ações para Grande Sertão: Veredas' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Desejados' }));

  await vi.waitFor(() => {
    expect(moveToShelfAction).toHaveBeenCalledWith('book-3', 'wishlist');
    expect(toast).toHaveBeenCalledWith('Grande Sertão: Veredas foi para Desejados.', expect.anything());
  });
  unmount();

  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <BookMenu bookId="book-4" displayedShelf="wishlist" title="A Hora da Estrela" />
    </NextIntlClientProvider>,
  );

  await user.click(screen.getByRole('button', { name: 'Mais ações para A Hora da Estrela' }));
  await user.click(await screen.findByRole('menuitem', { name: 'A ler' }));

  await vi.waitFor(() => {
    expect(moveToShelfAction).toHaveBeenCalledWith('book-4', 'to_read');
    expect(toast).toHaveBeenCalledWith('A Hora da Estrela foi para A ler.', expect.anything());
  });
});

test('Lido… opens FinishReadingDialog and submits Terminei with today filled in', async () => {
  markReadAction.mockResolvedValue({
    ok: true,
    data: {
      bookId: 'book-3',
      displayedShelf: 'finished' as DisplayedShelf,
      undo: { kind: 'remove_reading', readingId: 'reading-11', shelf: 'to_read' } as LibraryUndoValue,
    },
  });
  changeStatusAction.mockResolvedValue({
    ok: true,
    data: {
      bookId: 'book-1',
      displayedShelf: 'finished' as DisplayedShelf,
      undo: {
        kind: 'restore_reading',
        readingId: 'reading-1',
        status: 'reading' as ReadingStatus,
        progress: null,
        finishedOn: null,
      },
    },
  });

  const user = renderMenu({ bookId: 'book-3', displayedShelf: 'to_read', title: 'Grande Sertão: Veredas' });
  await user.click(screen.getByRole('button', { name: 'Mais ações para Grande Sertão: Veredas' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Lido…' }));

  const dlg = await screen.findByRole('dialog');
  expect(within(dlg).getByRole('heading', { name: 'Você terminou Grande Sertão: Veredas' })).toBeTruthy();

  await user.click(within(dlg).getByRole('button', { name: 'Mover para Lidos' }));

  await vi.waitFor(() => {
    expect(markReadAction).toHaveBeenCalledWith('book-3', { finishedOn: '2026-12-07' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  const userReading = renderMenu({
    bookId: 'book-1',
    displayedShelf: 'reading',
    openReadingId: 'reading-1',
    title: 'Torto Arado',
  });
  await userReading.click(screen.getByRole('button', { name: 'Mais ações para Torto Arado' }));
  await userReading.click(await screen.findByRole('menuitem', { name: 'Lido…' }));

  const readingDlg = await screen.findByRole('dialog');
  await userReading.click(within(readingDlg).getByRole('button', { name: 'Mover para Lidos' }));

  await vi.waitFor(() => {
    expect(changeStatusAction).toHaveBeenCalledWith('reading-1', { status: 'finished', finishedOn: '2026-12-07' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

test('Remover da biblioteca opens RemoveBookDialog', async () => {
  const user = renderMenu({ bookId: 'book-3', displayedShelf: 'to_read', title: 'Grande Sertão: Veredas' });
  await user.click(screen.getByRole('button', { name: 'Mais ações para Grande Sertão: Veredas' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Remover da biblioteca' }));

  expect(await screen.findByRole('alertdialog', { name: 'Remover Grande Sertão: Veredas?' })).toBeTruthy();
});

test('translates failed transition errors via toast.error without refreshing', async () => {
  moveToShelfAction.mockResolvedValue({ ok: false, errors: ['SHELF_WITH_OPEN_READING'] });

  const user = renderMenu({ bookId: 'book-5', displayedShelf: 'finished', title: 'Úrsula' });
  await user.click(screen.getByRole('button', { name: 'Mais ações para Úrsula' }));
  await user.click(await screen.findByRole('menuitem', { name: 'A ler' }));

  await vi.waitFor(() => {
    expect(toastError).toHaveBeenCalledWith(ptBR.errors.SHELF_WITH_OPEN_READING);
  });
  expect(toast).not.toHaveBeenCalled();
  expect(router.refresh).not.toHaveBeenCalled();
});

test('ignores stale in-flight transition resolution after <Activity> hide and closes open menu', async () => {
  let resolveFirst!: (value: ActionResult<LibraryChangeDTO>) => void;
  changeStatusAction.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveFirst = resolve;
    }),
  );

  const view = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <BookMenu bookId="book-1" displayedShelf="reading" openReadingId="reading-1" title="Torto Arado" />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view('visible'));
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Mais ações para Torto Arado' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Em pausa' }));
  expect(screen.getByRole('button', { name: 'Mais ações para Torto Arado' }).hasAttribute('disabled')).toBe(true);

  rerender(view('hidden'));
  rerender(view('visible'));

  // Trigger is re-enabled on returning to the page.
  expect(screen.getByRole('button', { name: 'Mais ações para Torto Arado' }).hasAttribute('disabled')).toBe(false);

  await act(async () => {
    resolveFirst({
      ok: true,
      data: { bookId: 'book-1', displayedShelf: 'paused' as DisplayedShelf, undo: null },
    });
  });

  expect(toast).not.toHaveBeenCalled();
  expect(toastError).not.toHaveBeenCalled();
  expect(router.refresh).not.toHaveBeenCalled();
});
