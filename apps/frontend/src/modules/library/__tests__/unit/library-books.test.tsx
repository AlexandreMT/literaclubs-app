import { Activity, type ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type {
  DisplayedShelf,
  LibraryBookCardDTO,
  LibraryBooksDTO,
  LibraryChangeDTO,
  LibraryUndoValue,
  ReadingStatus,
  Shelf,
} from '@literaclubs/library';
import type { ActionResult } from '../../data/library.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { BookListRow } from '../../components/book-list-row.component';
import { LibraryBooks } from '../../components/library-books.component';
import { ShelfChips } from '../../components/shelf-chips.component';
import { domCasmurro, grandeSertao, horaDaEstrela, tortoArado, ursula } from '../mock/shelves.mock';

type ToastOptions = {
  action?: {
    label: string;
    onClick: () => void;
  };
};

const {
  removeBookAction,
  moveToShelfAction,
  startReadingAction,
  markReadAction,
  changeStatusAction,
  undoAction,
  router,
  toast,
  toastError,
} = vi.hoisted(() => {
  const error = vi.fn<(message: string) => void>();
  const fn = Object.assign(vi.fn<(message: string, options?: ToastOptions) => void>(), { error });
  return {
    removeBookAction: vi.fn<(bookId: string) => Promise<ActionResult<null>>>(),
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
    undoAction: vi.fn<(bookId: string, undo: LibraryUndoValue) => Promise<ActionResult<LibraryChangeDTO>>>(),
    router: {
      push: vi.fn<(href: string, options?: { scroll?: boolean }) => void>(),
      refresh: vi.fn<() => void>(),
    },
    toast: fn,
    toastError: error,
  };
});

vi.mock('@/modules/library/data/library.actions', () => ({
  removeBookAction,
  moveToShelfAction,
  startReadingAction,
  markReadAction,
  changeStatusAction,
  undoAction,
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  removeBookAction.mockReset();
  moveToShelfAction.mockReset();
  startReadingAction.mockReset();
  markReadAction.mockReset();
  changeStatusAction.mockReset();
  undoAction.mockReset();
  router.push.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
  toastError.mockReset();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-07T15:00:00Z'));
});

afterEach(() => {
  document.documentElement.lang = '';
  vi.useRealTimers();
});

const baseCounts: Record<DisplayedShelf, number> = {
  reading: 2,
  paused: 1,
  to_read: 23,
  wishlist: 9,
  finished: 142,
  abandoned: 3,
};

const pausedBook: LibraryBookCardDTO = {
  bookId: 'book-paused',
  workId: 'work-paused',
  title: 'Cem Anos de Solidão',
  authors: ['Gabriel García Márquez'],
  displayedShelf: 'paused' as DisplayedShelf,
  reading: {
    readingId: 'reading-paused',
    number: 1,
    progress: { kind: 'page', value: 112 },
    totalPages: 448,
    startedOn: '2026-10-01',
    statusChangedAt: '2026-11-18T12:00:00.000Z',
  },
};

const abandonedBook: LibraryBookCardDTO = {
  bookId: 'book-abandoned',
  workId: 'work-abandoned',
  title: 'Macunaíma',
  authors: ['Mário de Andrade'],
  displayedShelf: 'abandoned' as DisplayedShelf,
};

const wishlistBook: LibraryBookCardDTO = {
  bookId: 'book-wishlist',
  workId: 'work-wishlist',
  title: 'Quarto de Despejo',
  authors: ['Carolina Maria de Jesus'],
  displayedShelf: 'wishlist' as DisplayedShelf,
};

function makeBooks(overrides: Partial<LibraryBooksDTO> = {}): LibraryBooksDTO {
  return {
    items: [tortoArado, grandeSertao, ursula, pausedBook, wishlistBook, abandonedBook],
    page: 1,
    pageSize: 24,
    total: 6,
    counts: { ...baseCounts },
    years: [2026, 2025],
    ...overrides,
  };
}

function renderBooks(
  books: LibraryBooksDTO = makeBooks(),
  props?: Partial<{
    view: 'grid' | 'list';
    shelf: DisplayedShelf;
    year: number;
    addBook: ReactNode;
    yearSummary: ReactNode;
  }>,
) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <LibraryBooks
        books={books}
        view={props?.view ?? 'grid'}
        shelf={props?.shelf}
        year={props?.year}
        addBook={props?.addBook ?? <button type="button">Adicionar livro</button>}
        yearSummary={props?.yearSummary}
      />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

test('ShelfChips shows counts for Todos and all 6 shelves and sets ?shelf= preserving view=list', () => {
  const { rerender } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ShelfChips counts={baseCounts} view="grid" shelf={'paused' as DisplayedShelf} />
    </NextIntlClientProvider>,
  );

  const nav = screen.getByRole('navigation', { name: 'Estantes' });
  expect(within(nav).getByRole('link', { name: 'Todos 180' }).getAttribute('href')).toBe('/library/books');
  expect(within(nav).getByRole('link', { name: 'Lendo 2' }).getAttribute('href')).toBe('/library/books?shelf=reading');
  expect(within(nav).getByRole('link', { name: 'A ler 23' }).getAttribute('href')).toBe('/library/books?shelf=to_read');
  expect(within(nav).getByRole('link', { name: 'Lidos 142' }).getAttribute('href')).toBe(
    '/library/books?shelf=finished',
  );
  expect(within(nav).getByRole('link', { name: 'Desejados 9' }).getAttribute('href')).toBe(
    '/library/books?shelf=wishlist',
  );
  expect(within(nav).getByRole('link', { name: 'Em pausa 1' }).getAttribute('href')).toBe(
    '/library/books?shelf=paused',
  );
  expect(within(nav).getByRole('link', { name: 'Abandonados 3' }).getAttribute('href')).toBe(
    '/library/books?shelf=abandoned',
  );

  expect(within(nav).getByRole('link', { name: 'Em pausa 1' }).getAttribute('aria-current')).toBe('page');
  expect(within(nav).getByRole('link', { name: 'Todos 180' }).getAttribute('aria-current')).toBeNull();

  rerender(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ShelfChips counts={baseCounts} view="list" />
    </NextIntlClientProvider>,
  );

  expect(within(nav).getByRole('link', { name: 'Todos 180' }).getAttribute('href')).toBe('/library/books?view=list');
  expect(within(nav).getByRole('link', { name: 'Todos 180' }).getAttribute('aria-current')).toBe('page');
  expect(within(nav).getByRole('link', { name: 'A ler 23' }).getAttribute('href')).toBe(
    '/library/books?shelf=to_read&view=list',
  );
  expect(within(nav).getByRole('link', { name: 'Em pausa 1' }).getAttribute('href')).toBe(
    '/library/books?shelf=paused&view=list',
  );
});

test('year selector lists Lidos em AAAA and Todos os anos and updates URL while preserving view', async () => {
  const user = renderBooks(makeBooks(), { view: 'list', shelf: 'to_read' as DisplayedShelf });

  const select = screen.getByRole('combobox', { name: 'Ano de conclusão' }) as HTMLSelectElement;
  expect(Array.from(select.options).map((option) => option.textContent)).toEqual([
    'Todos os anos',
    'Lidos em 2026',
    'Lidos em 2025',
  ]);
  expect(select.value).toBe('');

  await user.selectOptions(select, '2026');
  expect(router.push).toHaveBeenCalledWith('/library/books?year=2026&view=list');

  const userYear = renderBooks(makeBooks({ finishedInYear: 14 }), { view: 'grid', year: 2026 });
  const selects = screen.getAllByRole('combobox', { name: 'Ano de conclusão' }) as HTMLSelectElement[];
  const yearSelect = selects[1];
  expect(yearSelect.value).toBe('2026');

  await userYear.selectOptions(yearSelect, '');
  expect(router.push).toHaveBeenLastCalledWith('/library/books');
});

test('grid and list toggle sets aria-pressed and navigates preserving shelf, year, and page', async () => {
  const user = renderBooks(makeBooks({ page: 2, total: 30 }), {
    view: 'grid',
    shelf: 'to_read' as DisplayedShelf,
  });

  const gridBtn = screen.getByRole('button', { name: 'Grade' });
  const listBtn = screen.getByRole('button', { name: 'Lista' });
  expect(gridBtn.getAttribute('aria-pressed')).toBe('true');
  expect(listBtn.getAttribute('aria-pressed')).toBe('false');

  await user.click(listBtn);
  expect(router.push).toHaveBeenCalledWith('/library/books?shelf=to_read&view=list&page=2');

  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <LibraryBooks books={makeBooks({ finishedInYear: 14, page: 1 })} view="list" year={2026} addBook={null} />
    </NextIntlClientProvider>,
  );

  const listButtons = screen.getAllByRole('button', { name: 'Lista' });
  expect(listButtons[1].getAttribute('aria-pressed')).toBe('true');
  await user.click(screen.getAllByRole('button', { name: 'Grade' })[1]);
  expect(router.push).toHaveBeenLastCalledWith('/library/books?year=2026');
  unmount();
});

test('year view groups finished readings by month newest first, formats UTC months, and keys rereads uniquely', () => {
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

  const books = makeBooks({
    items: [
      {
        ...domCasmurro,
        bookId: 'book-reread',
        title: 'Dom Casmurro',
        finishedOn: '2026-08-02',
        reading: {
          readingId: 'reading-dc-2',
          number: 2,
          startedOn: '2026-06-14',
          statusChangedAt: '2026-08-02T12:00:00.000Z',
        },
      },
      {
        ...domCasmurro,
        bookId: 'book-reread',
        title: 'Dom Casmurro',
        finishedOn: '2026-02-10',
        reading: {
          readingId: 'reading-dc-1',
          number: 1,
          startedOn: '2026-01-12',
          statusChangedAt: '2026-02-10T12:00:00.000Z',
        },
      },
      {
        ...ursula,
        bookId: 'book-oct-1',
        title: 'Úrsula',
        finishedOn: '2026-10-01',
        reading: {
          readingId: 'reading-u-1',
          number: 1,
          startedOn: '2026-09-20',
          statusChangedAt: '2026-10-01T12:00:00.000Z',
        },
      },
      {
        ...horaDaEstrela,
        bookId: 'book-oct-2',
        title: 'A Hora da Estrela',
        displayedShelf: 'finished' as DisplayedShelf,
        finishedOn: '2026-10-31',
        reading: {
          readingId: 'reading-he-1',
          number: 1,
          statusChangedAt: '2026-10-31T12:00:00.000Z',
        },
      },
    ],
    total: 4,
    finishedInYear: 14,
  });

  renderBooks(books, {
    view: 'grid',
    year: 2026,
    yearSummary: <span>Meta: 14 de 24</span>,
  });

  expect(screen.getByRole('heading', { level: 2, name: '14 livros lidos em 2026' })).toBeTruthy();
  expect(screen.getByText('Meta: 14 de 24')).toBeTruthy();

  const monthSections = screen.getAllByRole('region');
  const monthHeadings = monthSections.map((section) => within(section).getByRole('heading', { level: 3 }).textContent);
  expect(monthHeadings).toEqual(['outubro', 'agosto', 'fevereiro']);

  const octSection = monthSections[0];
  expect(within(octSection).getByRole('link', { name: 'Úrsula' }).getAttribute('href')).toBe(
    '/library/books/book-oct-1?reading=1',
  );
  expect(within(octSection).getByText('1 de outubro')).toBeTruthy();
  expect(within(octSection).getByText('31 de outubro')).toBeTruthy();

  const augSection = monthSections[1];
  expect(within(augSection).getByRole('link', { name: 'Dom Casmurro' }).getAttribute('href')).toBe(
    '/library/books/book-reread?reading=2',
  );
  expect(within(augSection).getByText('2 de agosto · releitura')).toBeTruthy();

  const febSection = monthSections[2];
  expect(within(febSection).getByRole('link', { name: 'Dom Casmurro' }).getAttribute('href')).toBe(
    '/library/books/book-reread?reading=1',
  );

  expect(screen.getByRole('link', { name: 'Lidos 142' }).getAttribute('aria-current')).toBe('page');
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
});

test('list view renders BookListRow with shelves, date ranges, reread badge, BookMenu, and omits out-of-MVP labels', async () => {
  const rereadCard: LibraryBookCardDTO = {
    ...domCasmurro,
    bookId: 'book-dc',
    finishedOn: '2026-08-02',
    reading: {
      readingId: 'reading-dc-2',
      number: 2,
      startedOn: '2026-06-14',
      statusChangedAt: '2026-08-02T12:00:00.000Z',
    },
  };

  const user = renderBooks(
    makeBooks({
      items: [rereadCard, ursula, pausedBook, grandeSertao, wishlistBook, abandonedBook],
      total: 6,
      finishedInYear: 6,
    }),
    { view: 'list', year: 2026 },
  );

  expect(screen.getByText(/14 de junho a 2 de agosto/)).toBeTruthy();
  expect(screen.getByText('Relido 1 vez')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Dom Casmurro' }).getAttribute('href')).toBe(
    '/library/books/book-dc?reading=2',
  );

  await user.click(screen.getByRole('button', { name: 'Mais ações para Dom Casmurro' }));
  expect(await screen.findAllByRole('menuitem')).toHaveLength(4);

  expect(screen.queryByText(/Lista do ano/i)).toBeNull();
  expect(screen.queryByText(/Disponível p\/ troca|Disponível para troca/i)).toBeNull();
  expect(screen.queryByText(/à venda/i)).toBeNull();
});

test('paused BookListRow and grid card show where reader stopped and Retomar resumes with undo toast', async () => {
  const undoPayload: LibraryUndoValue = {
    kind: 'restore_reading',
    readingId: 'reading-paused',
    status: 'paused' as ReadingStatus,
    progress: { kind: 'page', value: 112 },
    finishedOn: null,
  };
  changeStatusAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'book-paused', displayedShelf: 'reading' as DisplayedShelf, undo: undoPayload },
  });
  undoAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'book-paused', displayedShelf: 'paused' as DisplayedShelf, undo: null },
  });

  const user = renderBooks(makeBooks({ items: [pausedBook], total: 1 }), {
    view: 'list',
    shelf: 'paused' as DisplayedShelf,
  });

  expect(screen.getByText(/Em pausa desde 18 de novembro/)).toBeTruthy();
  expect(screen.getByText(/parou na página 112 de 448/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Mais ações para Cem Anos de Solidão' })).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Retomar' }));

  await vi.waitFor(() => {
    expect(changeStatusAction).toHaveBeenCalledWith('reading-paused', { status: 'reading' });
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });
  expect(toast).toHaveBeenCalledWith(
    'Cem Anos de Solidão foi para Lendo.',
    expect.objectContaining({ action: expect.objectContaining({ label: 'Desfazer' }) }),
  );

  toast.mock.calls[0]?.[1]?.action?.onClick();
  await vi.waitFor(() => {
    expect(undoAction).toHaveBeenCalledWith('book-paused', undoPayload);
    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  // Also test percentage progress and grid card display
  const percentPaused: LibraryBookCardDTO = {
    ...pausedBook,
    bookId: 'book-paused-pct',
    title: 'Vidas Secas',
    reading: {
      readingId: 'reading-pct',
      number: 1,
      progress: { kind: 'percent', value: 45 },
      statusChangedAt: '2026-11-10T12:00:00.000Z',
    },
  };
  renderBooks(makeBooks({ items: [percentPaused], total: 1 }), {
    view: 'grid',
    shelf: 'paused' as DisplayedShelf,
  });
  expect(screen.getByText(/parou em 45%/)).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Retomar' })).toHaveLength(2);
});

test('Retomar guards against double-click, surfaces errors via toast.error, and ignores stale <Activity> responses', async () => {
  let resolveFirst!: (value: ActionResult<LibraryChangeDTO>) => void;
  changeStatusAction.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveFirst = resolve;
    }),
  );

  const view = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <BookListRow card={pausedBook} currentYear={2026} />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender, unmount } = render(view('visible'));
  const user = userEvent.setup();

  const btn = screen.getByRole('button', { name: 'Retomar' });
  await user.click(btn);
  expect(btn.hasAttribute('disabled')).toBe(true);
  await user.click(btn);
  expect(changeStatusAction).toHaveBeenCalledTimes(1);

  rerender(view('hidden'));
  rerender(view('visible'));
  expect(screen.getByRole('button', { name: 'Retomar' }).hasAttribute('disabled')).toBe(false);

  await act(async () => {
    resolveFirst({
      ok: true,
      data: { bookId: 'book-paused', displayedShelf: 'reading' as DisplayedShelf, undo: null },
    });
  });
  expect(toast).not.toHaveBeenCalled();
  expect(router.refresh).not.toHaveBeenCalled();

  changeStatusAction.mockResolvedValueOnce({ ok: false, errors: ['READING_NOT_FOUND'] });
  await user.click(screen.getByRole('button', { name: 'Retomar' }));
  await vi.waitFor(() => {
    expect(toastError).toHaveBeenCalledWith(ptBR.errors.READING_NOT_FOUND);
  });
  expect(router.refresh).not.toHaveBeenCalled();
  unmount();
});

test.each<[DisplayedShelf | undefined, number | undefined, string]>([
  [undefined, undefined, ptBR.library.books.empty.all],
  ['reading' as DisplayedShelf, undefined, ptBR.library.books.empty.reading],
  ['paused' as DisplayedShelf, undefined, ptBR.library.books.empty.paused],
  ['to_read' as DisplayedShelf, undefined, ptBR.library.books.empty.to_read],
  ['wishlist' as DisplayedShelf, undefined, ptBR.library.books.empty.wishlist],
  ['finished' as DisplayedShelf, undefined, ptBR.library.books.empty.finished],
  ['abandoned' as DisplayedShelf, undefined, ptBR.library.books.empty.abandoned],
  [undefined, 2024, 'Nenhum livro terminado em 2024. Leituras sem data não entram na contagem do ano.'],
])('empty state for shelf=%s year=%s shows its dedicated sentence', (shelf, year, expectedSentence) => {
  const emptyCounts: Record<DisplayedShelf, number> = {
    reading: 0,
    paused: 0,
    to_read: 0,
    wishlist: 0,
    finished: 0,
    abandoned: 0,
  };
  renderBooks(makeBooks({ items: [], total: 0, counts: emptyCounts, finishedInYear: year ? 0 : undefined }), {
    shelf,
    year,
  });

  expect(screen.getByText(expectedSentence)).toBeTruthy();
});

test('shows pagination controls when total exceeds pageSize and preserves shelf/view', async () => {
  const user = renderBooks(makeBooks({ page: 1, pageSize: 24, total: 30 }), {
    view: 'list',
    shelf: 'to_read' as DisplayedShelf,
  });

  const nextBtn = screen.getByRole('button', { name: 'Ir para a próxima página' });
  await user.click(nextBtn);
  expect(router.push).toHaveBeenCalledWith('/library/books?shelf=to_read&view=list&page=2');

  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <LibraryBooks books={makeBooks({ page: 1, pageSize: 24, total: 24 })} view="grid" addBook={null} />
    </NextIntlClientProvider>,
  );
  expect(screen.getAllByRole('button', { name: 'Ir para a próxima página' })).toHaveLength(1);
  unmount();
});

test('list view renders reading, to_read, wishlist, abandoned, undated finished, and out-of-range page state', () => {
  const undatedFinished: LibraryBookCardDTO = {
    bookId: 'book-undated',
    workId: 'work-undated',
    title: 'Quincas Borba',
    authors: ['Machado de Assis'],
    displayedShelf: 'finished' as DisplayedShelf,
  };
  const pausedPageOnly: LibraryBookCardDTO = {
    bookId: 'book-page-only',
    workId: 'work-page-only',
    title: 'A Paixão Segundo G.H.',
    authors: ['Clarice Lispector'],
    displayedShelf: 'paused' as DisplayedShelf,
    reading: {
      readingId: 'reading-page-only',
      number: 1,
      progress: { kind: 'page', value: 42 },
      statusChangedAt: '2025-12-31T20:00:00.000Z',
    },
  };

  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <LibraryBooks
        books={makeBooks({
          items: [tortoArado, grandeSertao, wishlistBook, abandonedBook, undatedFinished, pausedPageOnly],
          total: 6,
        })}
        view="list"
        addBook={null}
      />
    </NextIntlClientProvider>,
  );

  expect(screen.getByText('Lendo · Desde 3 de outubro · Página 182 de 264')).toBeTruthy();
  expect(screen.getByText('A ler', { selector: 'span' })).toBeTruthy();
  expect(screen.getByText('Desejados', { selector: 'span' })).toBeTruthy();
  expect(screen.getByText('Abandonado')).toBeTruthy();
  expect(screen.getByText('Lido · Sem data')).toBeTruthy();
  expect(screen.getByText('Em pausa desde 31 de dezembro de 2025 · parou na página 42')).toBeTruthy();
  unmount();

  vi.setSystemTime(new Date('2027-03-01T15:00:00Z'));
  const { unmount: unmountNextYear } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <LibraryBooks books={makeBooks({ items: [tortoArado], total: 1 })} view="list" addBook={null} />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText('Lendo · Desde 3 de outubro de 2026 · Página 182 de 264')).toBeTruthy();
  unmountNextYear();

  renderBooks(makeBooks({ items: [], page: 4, total: 30 }), {
    view: 'list',
    shelf: 'to_read' as DisplayedShelf,
  });
  expect(screen.getByText('Nenhum livro nesta página.')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Voltar para a primeira página' }).getAttribute('href')).toBe(
    '/library/books?shelf=to_read&view=list',
  );
});

test('yearView BookMenu passes openReadingId for books finished in 2026 and currently being reread (grid and list)', async () => {
  const rereadInProgress: LibraryBookCardDTO = {
    bookId: 'book-reread-open',
    workId: 'work-reread-open',
    title: 'Grande Sertão: Veredas',
    authors: ['João Guimarães Rosa'],
    displayedShelf: 'reading' as DisplayedShelf,
    openReadingId: 'reading-active-2',
    finishedOn: '2026-02-10',
    reading: {
      readingId: 'reading-finished-1',
      number: 1,
      startedOn: '2026-01-05',
      statusChangedAt: '2026-02-10T12:00:00.000Z',
    },
  };

  changeStatusAction.mockResolvedValue({
    ok: true,
    data: {
      bookId: 'book-reread-open',
      displayedShelf: 'paused' as DisplayedShelf,
      undo: null,
    },
  });

  const books = makeBooks({ items: [rereadInProgress], total: 1, finishedInYear: 1 });

  // Grid view
  const { unmount: unmountGrid } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <LibraryBooks books={books} view="grid" year={2026} addBook={null} />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Mais ações para Grande Sertão: Veredas' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Em pausa' }));

  await vi.waitFor(() => {
    expect(changeStatusAction).toHaveBeenCalledWith('reading-active-2', { status: 'paused' });
  });
  expect(toastError).not.toHaveBeenCalled();
  unmountGrid();

  // List view
  changeStatusAction.mockClear();
  const { unmount: unmountList } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <LibraryBooks books={books} view="list" year={2026} addBook={null} />
    </NextIntlClientProvider>,
  );

  await user.click(screen.getByRole('button', { name: 'Mais ações para Grande Sertão: Veredas' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Em pausa' }));

  await vi.waitFor(() => {
    expect(changeStatusAction).toHaveBeenCalledWith('reading-active-2', { status: 'paused' });
  });
  expect(toastError).not.toHaveBeenCalled();

  // "Lido…" in yearView targets openReadingId via changeStatusAction rather than calling markReadAction
  changeStatusAction.mockResolvedValue({
    ok: true,
    data: {
      bookId: 'book-reread-open',
      displayedShelf: 'finished' as DisplayedShelf,
      undo: null,
    },
  });
  await user.click(screen.getByRole('button', { name: 'Mais ações para Grande Sertão: Veredas' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Lido…' }));
  const dlg = await screen.findByRole('dialog');
  await user.click(within(dlg).getByRole('button', { name: 'Mover para Lidos' }));

  await vi.waitFor(() => {
    expect(changeStatusAction).toHaveBeenCalledWith('reading-active-2', {
      status: 'finished',
      finishedOn: '2026-12-07',
    });
  });
  expect(markReadAction).not.toHaveBeenCalled();
  unmountList();

  // Non-open shelf outside yearView does not pass openReadingId even if card.reading is present
  markReadAction.mockResolvedValue({
    ok: true,
    data: {
      bookId: 'book-to-read-past',
      displayedShelf: 'finished' as DisplayedShelf,
      undo: null,
    },
  });
  const toReadWithPast: LibraryBookCardDTO = {
    bookId: 'book-to-read-past',
    workId: 'work-to-read-past',
    title: 'Dom Casmurro',
    authors: ['Machado de Assis'],
    displayedShelf: 'to_read' as DisplayedShelf,
    reading: {
      readingId: 'reading-past-1',
      number: 1,
      statusChangedAt: '2025-05-01T12:00:00.000Z',
    },
  };
  renderBooks(makeBooks({ items: [toReadWithPast], total: 1 }), { view: 'grid' });

  await user.click(screen.getByRole('button', { name: 'Mais ações para Dom Casmurro' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Lido…' }));
  const toReadDlg = await screen.findByRole('dialog');
  await user.click(within(toReadDlg).getByRole('button', { name: 'Mover para Lidos' }));

  await vi.waitFor(() => {
    expect(markReadAction).toHaveBeenCalledWith('book-to-read-past', { finishedOn: '2026-12-07' });
  });
});
