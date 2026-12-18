import { Activity, type ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { DisplayedShelf, LibraryChangeDTO, ProgressValue } from '@literaclubs/library';
import type { ActionResult } from '../../data/library.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ProgressPopover } from '../../components/progress-popover.component';
import { ReadingCard } from '../../components/reading-card.component';
import { tortoArado } from '../mock/shelves.mock';

const { updateReadingProgressAction, changeStatusAction, markReadAction, undoAction, router, toast, toastError } =
  vi.hoisted(() => {
    const error = vi.fn<(message: string) => void>();
    const fn = Object.assign(vi.fn<(message: string) => void>(), { error });
    return {
      updateReadingProgressAction:
        vi.fn<(readingId: string, progress: ProgressValue) => Promise<ActionResult<LibraryChangeDTO>>>(),
      changeStatusAction: vi.fn(),
      markReadAction: vi.fn(),
      undoAction: vi.fn(),
      router: { refresh: vi.fn<() => void>() },
      toast: fn,
      toastError: error,
    };
  });

vi.mock('@/modules/library/data/library.actions', () => ({
  updateReadingProgressAction,
  changeStatusAction,
  markReadAction,
  undoAction,
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  updateReadingProgressAction.mockReset();
  changeStatusAction.mockReset();
  markReadAction.mockReset();
  undoAction.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
  toastError.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
  vi.useRealTimers();
});

function renderPopover(props?: { readingId?: string; progress?: ProgressValue; totalPages?: number }) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ProgressPopover
        readingId={props?.readingId ?? 'reading-1'}
        progress={props && 'progress' in props ? props.progress : { kind: 'page', value: 182 }}
        totalPages={props && 'totalPages' in props ? props.totalPages : 264}
      />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

test('Atualizar página saves on Enter and closes', async () => {
  updateReadingProgressAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'book-1', displayedShelf: 'reading' as DisplayedShelf, undo: null },
  });

  const user = renderPopover();
  await user.click(screen.getByRole('button', { name: 'Atualizar página' }));

  const dialog = await screen.findByRole('dialog');
  const input = within(dialog).getByLabelText('Página') as HTMLInputElement;
  expect(input.value).toBe('182');
  expect(within(dialog).getByText('de 264')).toBeTruthy();

  await user.clear(input);
  await user.type(input, '206{Enter}');

  await vi.waitFor(() => {
    expect(updateReadingProgressAction).toHaveBeenCalledWith('reading-1', { kind: 'page', value: 206 });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });
});

test('page progress above total pages is refused before sending', async () => {
  const user = renderPopover({ progress: { kind: 'page', value: 182 }, totalPages: 264 });
  await user.click(screen.getByRole('button', { name: 'Atualizar página' }));

  const dialog = await screen.findByRole('dialog');
  const input = within(dialog).getByLabelText('Página');
  await user.clear(input);
  await user.type(input, '300');
  await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

  expect(within(dialog).getByText(ptBR.errors.PROGRESS_PAGE_OVER_TOTAL)).toBeTruthy();
  expect(updateReadingProgressAction).not.toHaveBeenCalled();
  expect(router.refresh).not.toHaveBeenCalled();
});

test('supports percent progress when reading tracks percent or has no totalPages', async () => {
  updateReadingProgressAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'book-1', displayedShelf: 'reading' as DisplayedShelf, undo: null },
  });

  const user = renderPopover({ progress: { kind: 'percent', value: 40 }, totalPages: undefined });
  await user.click(screen.getByRole('button', { name: 'Atualizar página' }));

  const dialog = await screen.findByRole('dialog');
  const input = within(dialog).getByLabelText('Porcentagem') as HTMLInputElement;
  expect(input.value).toBe('40');
  expect(within(dialog).getByText('%')).toBeTruthy();

  await user.clear(input);
  await user.type(input, '120{Enter}');
  expect(within(dialog).getByText(ptBR.errors.PROGRESS_INVALID)).toBeTruthy();
  expect(updateReadingProgressAction).not.toHaveBeenCalled();

  await user.clear(input);
  await user.type(input, '75{Enter}');
  await vi.waitFor(() => {
    expect(updateReadingProgressAction).toHaveBeenCalledWith('reading-1', { kind: 'percent', value: 75 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

test('guards against double-submit, displays server errors inline, and ignores stale responses on <Activity> hide', async () => {
  let resolveFirst!: (value: ActionResult<LibraryChangeDTO>) => void;
  updateReadingProgressAction.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveFirst = resolve;
    }),
  );

  const view = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <ProgressPopover readingId="reading-1" progress={{ kind: 'page', value: 182 }} totalPages={264} />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view('visible'));
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Atualizar página' }));
  const input = within(await screen.findByRole('dialog')).getByLabelText('Página');
  await user.clear(input);
  await user.type(input, '210');

  const saveBtn = screen.getByRole('button', { name: 'Salvar' });
  await user.click(saveBtn);
  await user.click(screen.getByRole('button', { name: 'Salvando…' }));
  expect(updateReadingProgressAction).toHaveBeenCalledTimes(1);

  rerender(view('hidden'));
  rerender(view('visible'));
  expect(screen.queryByRole('dialog')).toBeNull();

  await act(async () => {
    resolveFirst({
      ok: true,
      data: { bookId: 'book-1', displayedShelf: 'reading' as DisplayedShelf, undo: null },
    });
  });
  expect(router.refresh).not.toHaveBeenCalled();

  updateReadingProgressAction.mockResolvedValueOnce({ ok: false, errors: ['READING_NOT_FOUND'] });
  await user.click(screen.getByRole('button', { name: 'Atualizar página' }));
  const reopenedInput = within(await screen.findByRole('dialog')).getByLabelText('Página') as HTMLInputElement;
  expect(reopenedInput.value).toBe('182');
  await user.click(screen.getByRole('button', { name: 'Salvar' }));

  expect(await screen.findByText(ptBR.errors.READING_NOT_FOUND)).toBeTruthy();
  expect(screen.getByRole('dialog')).toBeTruthy();
});

test('ReadingCard wires Atualizar página popover and Terminei action by default', async () => {
  updateReadingProgressAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'book-1', displayedShelf: 'reading' as DisplayedShelf, undo: null },
  });

  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ReadingCard card={tortoArado} currentYear={2026} />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Atualizar página' }));
  const dlg = await screen.findByRole('dialog');
  expect((within(dlg).getByLabelText('Página') as HTMLInputElement).value).toBe('182');
  await user.type(within(dlg).getByLabelText('Página'), '{Enter}');

  await vi.waitFor(() => {
    expect(updateReadingProgressAction).toHaveBeenCalledWith('reading-1', { kind: 'page', value: 182 });
  });
  expect(screen.getByRole('button', { name: 'Terminei' })).toBeTruthy();
});
