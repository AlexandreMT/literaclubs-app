import { Activity, type ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { BookPageQuoteDTO, BookPageReadingDTO, ReadingStatus, Visibility } from '@literaclubs/library';
import type { ActionResult } from '../../data/library.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { QuotesBlock } from '../../components/quotes-block.component';

type ToastOptions = {
  action?: {
    label: string;
    onClick: () => void;
  };
};

const { saveQuoteAction, updateQuoteAction, deleteQuoteAction, restoreQuoteAction, router, toast, toastError } =
  vi.hoisted(() => {
    const error = vi.fn<(message: string) => void>();
    const fn = Object.assign(vi.fn<(message: string, options?: ToastOptions) => void>(), { error });
    return {
      saveQuoteAction:
        vi.fn<
          (
            bookId: string,
            input: { readingId?: string; text: string; page: number; visibility: `${Visibility}` },
          ) => Promise<ActionResult<{ quoteId: string }>>
        >(),
      updateQuoteAction:
        vi.fn<
          (
            quoteId: string,
            patch: { text?: string; page?: number; visibility?: `${Visibility}` },
          ) => Promise<ActionResult<null>>
        >(),
      deleteQuoteAction: vi.fn<(quoteId: string) => Promise<ActionResult<null>>>(),
      restoreQuoteAction: vi.fn<(quoteId: string) => Promise<ActionResult<null>>>(),
      router: { refresh: vi.fn<() => void>() },
      toast: fn,
      toastError: error,
    };
  });

vi.mock('@/modules/library/data/library.actions', () => ({
  saveQuoteAction,
  updateQuoteAction,
  deleteQuoteAction,
  restoreQuoteAction,
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));

const BOOK_ID = 'book-dc';

const reading1: BookPageReadingDTO = {
  readingId: 'r-1',
  number: 1,
  status: 'finished' as ReadingStatus,
  totalPages: 200,
  ratingVisibility: 'private' as Visibility,
  isUndated: false,
};

const reading2: BookPageReadingDTO = {
  readingId: 'r-2',
  number: 2,
  status: 'finished' as ReadingStatus,
  totalPages: 256,
  ratingVisibility: 'public' as Visibility,
  isUndated: false,
};

const sampleQuotes: BookPageQuoteDTO[] = [
  {
    quoteId: 'q-1',
    readingId: 'r-2',
    readingNumber: 2,
    text: 'Uma noite destas, vindo da cidade para o Engenho Novo.',
    page: 9,
    visibility: 'public' as Visibility,
    createdAt: '2026-07-01T10:00:00.000Z',
  },
  {
    quoteId: 'q-2',
    readingId: 'r-1',
    readingNumber: 1,
    text: 'A vida é uma ópera e uma grande ópera.',
    page: 27,
    visibility: 'private' as Visibility,
    createdAt: '2009-03-15T10:00:00.000Z',
  },
];

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  saveQuoteAction.mockReset();
  updateQuoteAction.mockReset();
  deleteQuoteAction.mockReset();
  restoreQuoteAction.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
  toastError.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

function renderQuotes(props?: {
  quotes?: readonly BookPageQuoteDTO[];
  readings?: readonly BookPageReadingDTO[];
  selectedReading?: BookPageReadingDTO | null;
}) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <QuotesBlock
        bookId={BOOK_ID}
        quotes={props?.quotes ?? sampleQuotes}
        readings={props?.readings ?? [reading1, reading2]}
        selectedReading={props && 'selectedReading' in props ? props.selectedReading : reading2}
      />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

test('empty block (state 8) explains what it keeps and offers Nova citação', () => {
  renderQuotes({ quotes: [] });

  expect(screen.getByRole('heading', { level: 2, name: 'Citações' })).toBeTruthy();
  expect(screen.getByText('Guarde trechos com a página para achar depois.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Nova citação' })).toBeTruthy();
});

test('new quote opens at the top, defaults to private ("Só para você"), validates page required and totalPages', async () => {
  saveQuoteAction.mockResolvedValue({ ok: true, data: { quoteId: 'q-new' } });

  const user = renderQuotes();

  expect(screen.getByText('2, de todas as leituras')).toBeTruthy();
  expect(screen.getByText('Página 9 · segunda leitura')).toBeTruthy();
  expect(screen.getByText('Página 27 · primeira leitura')).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Nova citação' }));

  const section = screen.getByRole('region', { name: /Citações/ });
  const form = section.querySelector('form')!;
  expect(form).toBeTruthy();

  // New quote form sits ABOVE existing quote figures (at the top of the block).
  const firstFigure = section.querySelector('figure')!;
  expect(Boolean(form.compareDocumentPosition(firstFigure) & Node.DOCUMENT_POSITION_FOLLOWING)).toBe(true);

  expect(within(form).getByRole('button', { name: 'Só para você' }).getAttribute('aria-pressed')).toBe('true');
  expect(within(form).getByRole('button', { name: 'Público' }).getAttribute('aria-pressed')).toBe('false');
  expect(within(form).getByText('Público: vai aparecer no seu perfil e no feed.')).toBeTruthy();

  await user.type(within(form).getByLabelText('Trecho'), 'Olhos de ressaca.');
  await user.click(within(form).getByRole('button', { name: 'Guardar citação' }));

  // Page is required before sending.
  expect(await within(form).findByText(ptBR.errors.QUOTE_PAGE_INVALID)).toBeTruthy();
  expect(saveQuoteAction).not.toHaveBeenCalled();

  // Page above selected reading's totalPages (256) is refused before sending.
  await user.type(within(form).getByLabelText('Página'), '300');
  await user.click(within(form).getByRole('button', { name: 'Guardar citação' }));

  expect(await within(form).findByText(ptBR.errors.QUOTE_PAGE_OVER_TOTAL)).toBeTruthy();
  expect(saveQuoteAction).not.toHaveBeenCalled();

  await user.clear(within(form).getByLabelText('Página'));
  await user.type(within(form).getByLabelText('Página'), '71');
  await user.click(within(form).getByRole('button', { name: 'Guardar citação' }));

  await vi.waitFor(() => {
    expect(saveQuoteAction).toHaveBeenCalledWith(BOOK_ID, {
      readingId: 'r-2',
      text: 'Olhos de ressaca.',
      page: 71,
      visibility: 'private',
    });
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(section.querySelector('form')).toBeNull();
  });
});

test('quote menu edits inline against that quote reading totalPages and toggles visibility', async () => {
  updateQuoteAction.mockResolvedValue({ ok: true, data: null });

  // Selected reading is reading2 (256 pages), while q-2 belongs to reading1 (200 pages).
  const user = renderQuotes({ selectedReading: reading2 });

  // Toggle visibility on q-1 (currently public -> Deixar só para você).
  await user.click(screen.getByRole('button', { name: 'Mais ações para a citação da página 9' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Deixar só para você' }));

  await vi.waitFor(() => {
    expect(updateQuoteAction).toHaveBeenCalledWith('q-1', { visibility: 'private' });
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  // Edit q-2 (belongs to reading1, totalPages = 200).
  await user.click(screen.getByRole('button', { name: 'Mais ações para a citação da página 27' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Editar' }));

  const textInput = screen.getByLabelText('Trecho') as HTMLTextAreaElement;
  const pageInput = screen.getByLabelText('Página') as HTMLInputElement;
  expect(textInput.value).toBe('A vida é uma ópera e uma grande ópera.');
  expect(pageInput.value).toBe('27');

  // 220 is <= reading2's 256, but > reading1's 200 -> must refuse before sending!
  await user.clear(pageInput);
  await user.type(pageInput, '220');
  await user.click(screen.getByRole('button', { name: 'Salvar' }));
  expect(await screen.findByText(ptBR.errors.QUOTE_PAGE_OVER_TOTAL)).toBeTruthy();
  expect(updateQuoteAction).toHaveBeenCalledTimes(1);

  await user.clear(pageInput);
  await user.type(pageInput, '28');
  await user.click(screen.getByRole('button', { name: 'Público' }));
  await user.click(screen.getByRole('button', { name: 'Salvar' }));

  await vi.waitFor(() => {
    expect(updateQuoteAction).toHaveBeenLastCalledWith('q-2', {
      text: 'A vida é uma ópera e uma grande ópera.',
      page: 28,
      visibility: 'public',
    });
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });
});

test('excluir deletes directly with no confirmation dialog and Desfazer calls restoreQuoteAction once', async () => {
  deleteQuoteAction.mockResolvedValue({ ok: true, data: null });

  let resolveRestore!: (value: ActionResult<null>) => void;
  restoreQuoteAction.mockReturnValue(
    new Promise((resolve) => {
      resolveRestore = resolve;
    }),
  );

  const user = renderQuotes();

  await user.click(screen.getByRole('button', { name: 'Mais ações para a citação da página 9' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Excluir citação' }));

  expect(screen.queryByRole('alertdialog')).toBeNull();
  expect(screen.queryByRole('dialog')).toBeNull();

  await vi.waitFor(() => {
    expect(deleteQuoteAction).toHaveBeenCalledWith('q-1');
    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledTimes(1);
  });

  const [message, options] = toast.mock.calls[0]!;
  expect(message).toBe('Citação da página 9 excluída.');
  expect(options?.action?.label).toBe('Desfazer');

  // Double-clicking Desfazer sends restoreQuoteAction only once.
  options!.action!.onClick();
  options!.action!.onClick();
  expect(restoreQuoteAction).toHaveBeenCalledTimes(1);
  expect(restoreQuoteAction).toHaveBeenCalledWith('q-1');

  await act(async () => {
    resolveRestore({ ok: true, data: null });
  });
  expect(router.refresh).toHaveBeenCalledTimes(2);
});

test('hiding under <Activity> closes open quote form and ignores stale responses', async () => {
  let resolveSave!: (value: ActionResult<{ quoteId: string }>) => void;
  saveQuoteAction.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveSave = resolve;
    }),
  );

  const view = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <QuotesBlock
          bookId={BOOK_ID}
          quotes={sampleQuotes}
          readings={[reading1, reading2]}
          selectedReading={reading2}
        />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view('visible'));
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Nova citação' }));
  await user.type(screen.getByLabelText('Trecho'), 'Rascunho não salvo');
  await user.type(screen.getByLabelText('Página'), '40');
  await user.click(screen.getByRole('button', { name: 'Guardar citação' }));
  expect(saveQuoteAction).toHaveBeenCalledTimes(1);

  rerender(view('hidden'));
  rerender(view('visible'));

  expect(screen.queryByLabelText('Trecho')).toBeNull();

  await act(async () => {
    resolveSave({ ok: true, data: { quoteId: 'q-late' } });
  });
  expect(router.refresh).not.toHaveBeenCalled();

  // Re-opening starts fresh.
  await user.click(screen.getByRole('button', { name: 'Nova citação' }));
  expect((screen.getByLabelText('Trecho') as HTMLTextAreaElement).value).toBe('');
});

test('supports book-level quotes without a reading and allows retry when Desfazer fails', async () => {
  saveQuoteAction.mockResolvedValueOnce({ ok: false, errors: ['BOOK_NOT_FOUND'] });
  deleteQuoteAction.mockResolvedValueOnce({ ok: true, data: null });
  restoreQuoteAction
    .mockResolvedValueOnce({ ok: false, errors: ['QUOTE_NOT_FOUND'] })
    .mockResolvedValueOnce({ ok: true, data: null });

  const bookLevelQuote: BookPageQuoteDTO = {
    quoteId: 'q-book',
    text: 'Sem leitura vinculada.',
    page: 12,
    visibility: 'private' as Visibility,
    createdAt: '2026-12-01T10:00:00.000Z',
  };

  const user = renderQuotes({
    quotes: [bookLevelQuote],
    readings: [],
    selectedReading: null,
  });

  expect(screen.getByText('1')).toBeTruthy();
  expect(screen.getByText('Página 12')).toBeTruthy();

  // Text required + server error notice on failure.
  await user.click(screen.getByRole('button', { name: 'Nova citação' }));
  await user.click(screen.getByRole('button', { name: 'Guardar citação' }));
  expect(await screen.findByText(ptBR.errors.QUOTE_TEXT_REQUIRED)).toBeTruthy();

  await user.type(screen.getByLabelText('Trecho'), 'Trecho sem leitura');
  await user.type(screen.getByLabelText('Página'), '400');
  await user.click(screen.getByRole('button', { name: 'Guardar citação' }));

  await vi.waitFor(() => {
    expect(saveQuoteAction).toHaveBeenCalledWith(BOOK_ID, {
      text: 'Trecho sem leitura',
      page: 400,
      visibility: 'private',
    });
  });
  expect(await screen.findByText(ptBR.errors.BOOK_NOT_FOUND)).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Cancelar' }));

  // Delete and verify Desfazer retries after a failure.
  await user.click(screen.getByRole('button', { name: 'Mais ações para a citação da página 12' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Excluir citação' }));

  await vi.waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
  const undoActionFn = toast.mock.calls[0]?.[1]?.action?.onClick;
  undoActionFn?.();

  await vi.waitFor(() => {
    expect(toastError).toHaveBeenCalledWith(ptBR.errors.QUOTE_NOT_FOUND);
  });

  undoActionFn?.();
  await vi.waitFor(() => {
    expect(restoreQuoteAction).toHaveBeenCalledTimes(2);
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });
});
