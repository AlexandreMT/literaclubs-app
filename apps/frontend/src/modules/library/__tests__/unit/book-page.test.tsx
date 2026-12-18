import { Activity, type ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { EditionSummaryDTO } from '@literaclubs/catalog';
import type {
  BookPageDTO,
  BookPageReadingDTO,
  DisplayedShelf,
  LibraryChangeDTO,
  ReadingStatus,
  Visibility,
} from '@literaclubs/library';
import type { ActionResult } from '../../data/library.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { BookPage } from '../../components/book-page.component';
import { type EditionPickerActions } from '../../components/reading-form.component';

const {
  updateReadingProgressAction,
  updateReadingAction,
  updateReadingNotesAction,
  rateReadingAction,
  deleteReadingAction,
  saveQuoteAction,
  updateQuoteAction,
  deleteQuoteAction,
  restoreQuoteAction,
  recordPastReadingAction,
  startReadingAction,
  changeStatusAction,
  moveToShelfAction,
  markReadAction,
  removeBookAction,
  undoAction,
  router,
  toast,
} = vi.hoisted(() => ({
  updateReadingProgressAction: vi.fn(),
  updateReadingAction: vi.fn(),
  updateReadingNotesAction: vi.fn(),
  rateReadingAction: vi.fn(),
  deleteReadingAction: vi.fn(),
  saveQuoteAction: vi.fn(),
  updateQuoteAction: vi.fn(),
  deleteQuoteAction: vi.fn(),
  restoreQuoteAction: vi.fn(),
  recordPastReadingAction:
    vi.fn<
      (bookId: string, input?: { startedOn?: string; finishedOn?: string }) => Promise<ActionResult<LibraryChangeDTO>>
    >(),
  startReadingAction: vi.fn(),
  changeStatusAction: vi.fn(),
  moveToShelfAction: vi.fn(),
  markReadAction: vi.fn(),
  removeBookAction: vi.fn(),
  undoAction: vi.fn(),
  router: {
    push: vi.fn<(href: string) => void>(),
    replace: vi.fn<(href: string) => void>(),
    refresh: vi.fn<() => void>(),
  },
  toast: Object.assign(vi.fn<(message: string, options?: unknown) => void>(), {
    error: vi.fn<(message: string) => void>(),
  }),
}));

vi.mock('@/modules/library/data/library.actions', () => ({
  updateReadingProgressAction,
  updateReadingAction,
  updateReadingNotesAction,
  rateReadingAction,
  deleteReadingAction,
  saveQuoteAction,
  updateQuoteAction,
  deleteQuoteAction,
  restoreQuoteAction,
  recordPastReadingAction,
  startReadingAction,
  changeStatusAction,
  moveToShelfAction,
  markReadAction,
  removeBookAction,
  undoAction,
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));

const BOOK_ID = 'book-dc';
const WORK_ID = 'work-dc';

const reading1: BookPageReadingDTO = {
  readingId: 'r-1',
  number: 1,
  status: 'finished' as ReadingStatus,
  startedOn: '2009-03',
  finishedOn: '2009-04',
  rating: 3,
  ratingVisibility: 'private' as Visibility,
  isUndated: false,
};

const reading2: BookPageReadingDTO = {
  readingId: 'r-2',
  number: 2,
  status: 'finished' as ReadingStatus,
  totalPages: 256,
  startedOn: '2026-06-14',
  finishedOn: '2026-08-02',
  progress: { kind: 'page', value: 256 },
  rating: 4,
  ratingVisibility: 'public' as Visibility,
  clubId: 'club-1',
  clubReadingId: 'club-reading-1',
  isUndated: false,
};

function makeBookPage(overrides: Partial<BookPageDTO> = {}): BookPageDTO {
  return {
    bookId: BOOK_ID,
    work: {
      workId: WORK_ID,
      title: 'Dom Casmurro',
      authors: ['Machado de Assis'],
      unreviewed: false,
      defaultEdition: {
        editionId: 'ed-1',
        pageCount: 256,
        publishedYear: 2019,
      },
    },
    displayedShelf: 'finished' as DisplayedShelf,
    preferredEditionId: 'ed-1',
    rereadCount: 1,
    readings: [reading1, reading2],
    selected: {
      ...reading2,
      notes: 'O narrador é advogado e defende a própria causa.',
    },
    quotes: [],
    ...overrides,
  };
}

const editionPicker: EditionPickerActions = {
  load: vi
    .fn<(workId: string) => Promise<ActionResult<EditionSummaryDTO[]>>>()
    .mockResolvedValue({ ok: true, data: [] }),
  importByIsbn: vi.fn(),
};

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  updateReadingProgressAction.mockReset();
  updateReadingAction.mockReset();
  updateReadingNotesAction.mockReset();
  rateReadingAction.mockReset();
  deleteReadingAction.mockReset();
  saveQuoteAction.mockReset();
  updateQuoteAction.mockReset();
  deleteQuoteAction.mockReset();
  restoreQuoteAction.mockReset();
  recordPastReadingAction.mockReset();
  startReadingAction.mockReset();
  changeStatusAction.mockReset();
  moveToShelfAction.mockReset();
  markReadAction.mockReset();
  removeBookAction.mockReset();
  undoAction.mockReset();
  router.push.mockReset();
  router.replace.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
  toast.error.mockReset();

  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 7, 15, 0, 0));
});

afterEach(() => {
  document.documentElement.lang = '';
  vi.useRealTimers();
});

function renderBookPage(
  page: BookPageDTO = makeBookPage(),
  slots?: Partial<{
    clubField: React.ReactNode;
    quotes: React.ReactNode;
    rating: React.ReactNode;
  }>,
) {
  return {
    ...render(
      <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
        <BookPage page={page} editionPicker={editionPicker} {...slots} />
      </NextIntlClientProvider>,
    ),
    user: userEvent.setup(),
  };
}

test('Relido 1 vez / Relido 2 vezes', () => {
  const { rerender } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <BookPage page={makeBookPage({ rereadCount: 1 })} editionPicker={editionPicker} />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText('Lido · Relido 1 vez')).toBeTruthy();

  rerender(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <BookPage page={makeBookPage({ rereadCount: 2 })} editionPicker={editionPicker} />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText('Lido · Relido 2 vezes')).toBeTruthy();
});

test('Ver on the first reading sets ?reading=1 and swaps the block and notes, not the quotes', () => {
  const quotesSlot = (
    <section aria-label="Citações">
      <p>Uma noite destas...</p>
    </section>
  );
  const ratingSlot = <div data-testid="rating-slot">Nota slot</div>;

  const { rerender } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <BookPage page={makeBookPage()} editionPicker={editionPicker} quotes={quotesSlot} rating={ratingSlot} />
    </NextIntlClientProvider>,
  );

  expect(screen.getByRole('heading', { level: 2, name: '2ª leitura' })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Observações da 2ª leitura' })).toBeTruthy();
  expect(screen.getByText('49 dias · 5 páginas/dia')).toBeTruthy();
  expect(screen.getByTestId('rating-slot')).toBeTruthy();
  expect(screen.getByText('Uma noite destas...')).toBeTruthy();

  const readingsSection = screen.getByRole('region', { name: /Leituras deste livro/ });
  const verLink = within(readingsSection).getByRole('link', { name: 'Ver' });
  expect(verLink.getAttribute('href')).toBe('/library/books/book-dc?reading=1');
  expect(within(readingsSection).getByText('Releitura · com o clube · nota 4')).toBeTruthy();
  expect(within(readingsSection).getByText('Leitura individual · nota 3')).toBeTruthy();

  // Simulate navigating to ?reading=1 where server sends selected = reading1 while quotes stay the same
  rerender(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <BookPage
        page={makeBookPage({
          selected: { ...reading1, notes: 'Li na escola em 2009.' },
        })}
        editionPicker={editionPicker}
        quotes={quotesSlot}
        rating={ratingSlot}
      />
    </NextIntlClientProvider>,
  );

  expect(screen.getByText('Leitura anterior')).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: '1ª leitura' })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Observações da 1ª leitura' })).toBeTruthy();
  expect(screen.getByText('Li na escola em 2009.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Voltar para a leitura mais recente' }).getAttribute('href')).toBe(
    '/library/books/book-dc',
  );
  // Quotes slot remains untouched across ?reading=1 swap
  expect(screen.getByText('Uma noite destas...')).toBeTruthy();
});

test('a past reading accepts month and year only', async () => {
  recordPastReadingAction.mockResolvedValue({
    ok: true,
    data: { bookId: BOOK_ID, displayedShelf: 'finished' as DisplayedShelf, undo: null },
  });

  const { user } = renderBookPage();
  await user.click(screen.getByRole('button', { name: 'Registrar uma leitura antiga' }));

  const dlg = await screen.findByRole('dialog', { name: 'Leitura antiga' });
  await user.type(within(dlg).getByLabelText('Comecei'), '03/2009');
  await user.type(within(dlg).getByLabelText('Terminei'), '04/2009');
  await user.click(within(dlg).getByRole('button', { name: 'Registrar' }));

  await vi.waitFor(() => {
    expect(recordPastReadingAction).toHaveBeenCalledWith(BOOK_ID, {
      startedOn: '2009-03',
      finishedOn: '2009-04',
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });
});

test('past reading supports undated checkbox and refuses startedOn without finishedOn', async () => {
  recordPastReadingAction.mockResolvedValue({
    ok: true,
    data: { bookId: BOOK_ID, displayedShelf: 'finished' as DisplayedShelf, undo: null },
  });

  const { user } = renderBookPage();
  await user.click(screen.getByRole('button', { name: 'Registrar uma leitura antiga' }));

  const dlg = await screen.findByRole('dialog', { name: 'Leitura antiga' });
  await user.type(within(dlg).getByLabelText('Comecei'), '03/2009');
  await user.click(within(dlg).getByRole('button', { name: 'Registrar' }));

  expect(within(dlg).getByText(ptBR.errors.READING_FINISH_DATE_REQUIRED)).toBeTruthy();
  expect(recordPastReadingAction).not.toHaveBeenCalled();

  await user.click(within(dlg).getByLabelText('Não lembro as datas'));
  await user.click(within(dlg).getByRole('button', { name: 'Registrar' }));

  await vi.waitFor(() => {
    expect(recordPastReadingAction).toHaveBeenCalledWith(BOOK_ID, {});
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

test('Ler de novo opens RereadDialog with next Fraunces reading ordinal and optional clubField slot', async () => {
  startReadingAction.mockResolvedValue({
    ok: true,
    data: { bookId: BOOK_ID, displayedShelf: 'reading' as DisplayedShelf, undo: null },
  });

  const { user } = renderBookPage(makeBookPage(), {
    clubField: <div data-testid="reread-club">Clube select</div>,
  });

  await user.click(screen.getByRole('button', { name: 'Ler de novo' }));
  const dlg = await screen.findByRole('dialog');
  expect(within(dlg).getByRole('heading', { name: 'Começar a 3ª leitura de Dom Casmurro' })).toBeTruthy();
  expect((within(dlg).getByLabelText('Comecei em') as HTMLInputElement).value).toBe('07/12/2026');
  expect(within(dlg).getByTestId('reread-club')).toBeTruthy();

  await user.click(within(dlg).getByRole('button', { name: 'Começar' }));

  await vi.waitFor(() => {
    expect(startReadingAction).toHaveBeenCalledWith(BOOK_ID, {
      startedOn: '2026-12-07',
      editionId: 'ed-1',
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });
});

test('ReadingNotes keeps empty block (state 8) and saves edited notes via updateReadingNotesAction', async () => {
  updateReadingNotesAction.mockResolvedValue({ ok: true, data: null });

  const { user } = renderBookPage(
    makeBookPage({
      selected: { ...reading2, notes: undefined },
    }),
  );

  const notesRegion = screen.getByRole('region', { name: /Observações da 2ª leitura/ });
  expect(within(notesRegion).getByText(/segunda leitura/)).toBeTruthy();
  expect(within(notesRegion).getByText('Só para você')).toBeTruthy();

  await user.click(within(notesRegion).getByRole('button', { name: 'Escrever observações' }));
  await user.type(within(notesRegion).getByLabelText('Observações'), 'Nova impressão do livro.');
  await user.click(within(notesRegion).getByRole('button', { name: 'Salvar' }));

  await vi.waitFor(() => {
    expect(updateReadingNotesAction).toHaveBeenCalledWith('r-2', 'Nova impressão do livro.');
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });
});

test('active reading shows status menu (without A ler/Desejados), Terminei, and ProgressPopover in ReadingBlock', async () => {
  updateReadingProgressAction.mockResolvedValue({
    ok: true,
    data: { bookId: BOOK_ID, displayedShelf: 'reading' as DisplayedShelf, undo: null },
  });

  const activeReading: BookPageReadingDTO = {
    readingId: 'r-active',
    number: 1,
    status: 'reading' as ReadingStatus,
    totalPages: 448,
    startedOn: '2026-11-12',
    progress: { kind: 'page', value: 112 },
    ratingVisibility: 'private' as Visibility,
    isUndated: false,
  };

  const { user } = renderBookPage(
    makeBookPage({
      displayedShelf: 'reading' as DisplayedShelf,
      rereadCount: 0,
      readings: [activeReading],
      selected: activeReading,
    }),
  );

  expect(screen.getByText('Lendo · leitura individual')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Terminei' })).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Estante: Lendo. Mudar' }));
  const statusItems = await screen.findAllByRole('menuitem');
  expect(statusItems.map((el) => el.textContent)).toEqual(['Lendo', 'Em pausa', 'Abandonei', 'Lido…']);

  await user.keyboard('{Escape}');
  await user.click(screen.getByRole('button', { name: 'Atualizar página' }));
  const dlg = await screen.findByRole('dialog');
  await user.clear(within(dlg).getByLabelText('Página'));
  await user.type(within(dlg).getByLabelText('Página'), '200{Enter}');

  await vi.waitFor(() => {
    expect(updateReadingProgressAction).toHaveBeenCalledWith('r-active', { kind: 'page', value: 200 });
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });
});

test('hiding under <Activity> exits inline edit mode and resets state in ReadingBlock and ReadingNotes', async () => {
  let resolveNotes!: (value: ActionResult<null>) => void;
  updateReadingNotesAction.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveNotes = resolve;
    }),
  );

  const view = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <BookPage page={makeBookPage()} editionPicker={editionPicker} />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view('visible'));
  const user = userEvent.setup();

  // Open inline edit mode on ReadingBlock ("Editar") and verify ReadingForm renders
  const readingRegion = screen.getByRole('region', { name: '2ª leitura' });
  await user.click(within(readingRegion).getByRole('button', { name: 'Editar' }));
  expect(screen.getByText('Editando')).toBeTruthy();

  // Open inline edit mode on ReadingNotes, modify draft, and start saving
  const notesRegion = screen.getByRole('region', { name: 'Observações da 2ª leitura' });
  await user.click(within(notesRegion).getByRole('button', { name: 'Editar observações' }));
  const textarea = within(notesRegion).getByLabelText('Observações') as HTMLTextAreaElement;
  await user.clear(textarea);
  await user.type(textarea, 'Rascunho alterado');
  await user.click(within(notesRegion).getByRole('button', { name: 'Salvar' }));
  expect(within(notesRegion).getByRole('button', { name: 'Salvando…' }).hasAttribute('disabled')).toBe(true);

  // Hide and re-show under <Activity>: both inline editors exit back to view mode
  rerender(view('hidden'));
  rerender(view('visible'));

  expect(screen.queryByText('Editando')).toBeNull();
  expect(
    within(screen.getByRole('region', { name: '2ª leitura' })).getByRole('button', { name: 'Editar' }),
  ).toBeTruthy();

  const restoredNotesRegion = screen.getByRole('region', { name: 'Observações da 2ª leitura' });
  expect(within(restoredNotesRegion).getByText('O narrador é advogado e defende a própria causa.')).toBeTruthy();
  expect(within(restoredNotesRegion).queryByLabelText('Observações')).toBeNull();

  // Re-opening ReadingNotes finds the original saved text, not the discarded draft
  await user.click(within(restoredNotesRegion).getByRole('button', { name: 'Editar observações' }));
  expect((within(restoredNotesRegion).getByLabelText('Observações') as HTMLTextAreaElement).value).toBe(
    'O narrador é advogado e defende a própria causa.',
  );

  // Late resolution of the pre-hide save request must be ignored without refreshing
  await act(async () => {
    resolveNotes({ ok: true, data: null });
  });
  expect(router.refresh).not.toHaveBeenCalled();
});

test('renders default RatingField inside ReadingBlock and default QuotesBlock when slots are omitted', async () => {
  rateReadingAction.mockResolvedValue({ ok: true, data: null });
  saveQuoteAction.mockResolvedValue({ ok: true, data: { quoteId: 'q-1' } });

  const { user } = renderBookPage();

  const readingRegion = screen.getByRole('region', { name: '2ª leitura' });
  expect(within(readingRegion).getByText('Sua nota nesta leitura')).toBeTruthy();
  await user.click(within(readingRegion).getByRole('radio', { name: '5' }));

  await vi.waitFor(() => {
    expect(rateReadingAction).toHaveBeenCalledWith('r-2', { rating: 5, visibility: 'public' });
  });

  const quotesRegion = screen.getByRole('region', { name: 'Citações' });
  expect(within(quotesRegion).getByText('Guarde trechos com a página para achar depois.')).toBeTruthy();
  await user.click(within(quotesRegion).getByRole('button', { name: 'Nova citação' }));
  await user.type(within(quotesRegion).getByLabelText('Trecho'), 'Olhos de ressaca.');
  await user.type(within(quotesRegion).getByLabelText('Página'), '71');
  await user.click(within(quotesRegion).getByRole('button', { name: 'Guardar citação' }));

  await vi.waitFor(() => {
    expect(saveQuoteAction).toHaveBeenCalledWith(BOOK_ID, {
      readingId: 'r-2',
      text: 'Olhos de ressaca.',
      page: 71,
      visibility: 'private',
    });
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });
});
