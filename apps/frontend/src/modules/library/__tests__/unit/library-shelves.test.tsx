import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type {
  DisplayedShelf,
  LibraryChangeDTO,
  LibraryShelvesDTO,
  LibraryUndoValue,
  ReadingStatus,
  Shelf,
} from '@literaclubs/library';
import type { ActionResult } from '../../data/library.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { LibraryShelves } from '../../components/library-shelves.component';
import { cemAnos, emptyShelves, fullShelves, grandeSertao, horaDaEstrela, tortoArado } from '../mock/shelves.mock';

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
  const fn = Object.assign(vi.fn<(message: string) => void>(), { error });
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
    router: { refresh: vi.fn<() => void>() },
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
  removeBookAction.mockReset();
  moveToShelfAction.mockReset();
  startReadingAction.mockReset();
  markReadAction.mockReset();
  changeStatusAction.mockReset();
  undoAction.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
  toastError.mockReset();
});

function renderShelves(
  shelves: LibraryShelvesDTO = fullShelves,
  props?: Partial<{
    addBook: React.ReactNode;
    yearSummary: React.ReactNode;
    renderMenu: React.ComponentProps<typeof LibraryShelves>['renderMenu'];
  }>,
) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <LibraryShelves
        shelves={shelves}
        addBook={props?.addBook ?? <button type="button">Adicionar livro</button>}
        {...props}
      />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

test('shows Lendo agora, A ler and Lidos from the DTO', () => {
  renderShelves();

  const readingSection = screen.getByRole('region', { name: /Lendo agora/ });
  expect(within(readingSection).getByRole('heading', { level: 2 }).textContent).toBe('Lendo agora2');
  expect(within(readingSection).getByRole('link', { name: 'Torto Arado' }).getAttribute('href')).toBe(
    '/library/books/book-1',
  );
  expect(
    within(readingSection).getByText((_, node) => node?.tagName === 'SPAN' && node.textContent === 'Página 182 de 264'),
  ).toBeTruthy();
  expect(within(readingSection).getByText('69%')).toBeTruthy();
  expect(within(readingSection).getByText('Desde 12 de novembro')).toBeTruthy();
  expect(within(readingSection).getByRole('link', { name: 'Cem Anos de Solidão' }).getAttribute('href')).toBe(
    '/library/books/book-2',
  );

  const toReadSection = screen.getByRole('region', { name: /A ler/ });
  expect(within(toReadSection).getByRole('heading', { level: 2 }).textContent).toBe('A ler23 na estante');
  expect(within(toReadSection).getByRole('link', { name: 'Grande Sertão: Veredas' }).getAttribute('href')).toBe(
    '/library/books/book-3',
  );
  expect(within(toReadSection).getByRole('link', { name: 'Ver os 23 livros da estante' }).getAttribute('href')).toBe(
    '/library/books?shelf=to_read',
  );

  const finishedSection = screen.getByRole('region', { name: /Lidos/ });
  expect(within(finishedSection).getByRole('heading', { level: 2 }).textContent).toBe('Lidos142');
  expect(
    within(finishedSection)
      .getByRole('link', { name: /Úrsula/ })
      .getAttribute('href'),
  ).toBe('/library/books/book-5');
  expect(within(finishedSection).getByText('28 de outubro')).toBeTruthy();
  expect(within(finishedSection).getByRole('link', { name: 'Ver os 142 lidos' }).getAttribute('href')).toBe(
    '/library/books?shelf=finished',
  );

  expect(screen.getByRole('link', { name: 'Ver todos' }).getAttribute('href')).toBe('/library/books');
  expect(screen.getByRole('link', { name: 'Desejados (9)' }).getAttribute('href')).toBe(
    '/library/books?shelf=wishlist',
  );
  expect(screen.queryByRole('link', { name: /Em pausa/ })).toBeNull();
  expect(screen.queryByText(/Lista do ano/i)).toBeNull();
  expect(screen.queryByText(/Disponível p\/ troca|Disponível para troca/i)).toBeNull();
  expect(screen.queryByText(/à venda/i)).toBeNull();
  expect(screen.queryByText(/resenha/i)).toBeNull();
});

test('with nothing in Lendo, suggests the first A ler book (state 5)', () => {
  const shelves: LibraryShelvesDTO = {
    ...fullShelves,
    reading: [],
    toReadSample: [grandeSertao, horaDaEstrela],
    counts: { ...fullShelves.counts, reading: 0 },
  };
  renderShelves(shelves);

  const readingSection = screen.getByRole('region', { name: /Lendo agora/ });
  expect(within(readingSection).getByRole('heading', { level: 2 }).textContent).toBe('Lendo agora0');
  expect(within(readingSection).getByText(/Nenhum livro aberto agora\./)).toBeTruthy();
  expect(within(readingSection).getByText('Grande Sertão: Veredas', { selector: 'strong' })).toBeTruthy();
  expect(within(readingSection).getByRole('link', { name: 'Abrir livro' }).getAttribute('href')).toBe(
    '/library/books/book-3',
  );
  expect(within(readingSection).queryByText(/lista do ano/i)).toBeNull();
});

test('without yearSummary shows "14 livros lidos em 2026"; with 1, "1 livro lido em 2026"; with 0, "0 livros lidos em 2026"', () => {
  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <LibraryShelves shelves={fullShelves} addBook={null} />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText('14 livros lidos em 2026')).toBeTruthy();
  unmount();

  const { unmount: unmountOne } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <LibraryShelves shelves={{ ...fullShelves, finishedThisYear: 1 }} addBook={null} />
    </NextIntlClientProvider>,
  );
  expect(screen.getByText('1 livro lido em 2026')).toBeTruthy();
  unmountOne();

  renderShelves({ ...fullShelves, finishedThisYear: 0 });
  expect(screen.getByText('0 livros lidos em 2026')).toBeTruthy();
});

test('handles undated finished books, month-only dates, and prior-year dates without shifting calendar days', () => {
  renderShelves({
    ...fullShelves,
    reading: [],
    toReadSample: [],
    recentFinished: [
      { ...grandeSertao, bookId: 'b-undated', title: 'Livro Sem Data', displayedShelf: 'finished' as DisplayedShelf },
      {
        ...horaDaEstrela,
        bookId: 'b-month',
        title: 'Livro de Mês',
        displayedShelf: 'finished' as DisplayedShelf,
        finishedOn: '2025-03',
      },
      {
        ...tortoArado,
        bookId: 'b-prev-year',
        title: 'Livro Ano Passado',
        displayedShelf: 'finished' as DisplayedShelf,
        finishedOn: '2025-12-31',
      },
    ],
    counts: { ...fullShelves.counts, reading: 0, to_read: 0, finished: 3 },
  });

  expect(screen.getByText('Sem data')).toBeTruthy();
  expect(screen.getByText('março de 2025')).toBeTruthy();
  expect(screen.getByText('31 de dezembro de 2025')).toBeTruthy();
  expect(
    within(screen.getByRole('region', { name: /Lendo agora/ })).getByText(
      'Nenhum livro aberto agora. Escolha um título da estante A ler para começar.',
    ),
  ).toBeTruthy();
});

test('BookCover falls back to the typographic placeholder when an image fails to load', async () => {
  const { fireEvent } = await import('@testing-library/react');
  renderShelves({ ...fullShelves, reading: [cemAnos], toReadSample: [], recentFinished: [] });

  const img = document.querySelector('img');
  expect(img).toBeTruthy();
  fireEvent.error(img!);

  expect(document.querySelector('img')).toBeNull();
  expect(screen.getByText('Gabriel García Márquez', { selector: 'small' })).toBeTruthy();
});

test('uses yearSummary slot when provided instead of the default count', () => {
  renderShelves(fullShelves, { yearSummary: <span>Meta customizada</span> });
  expect(screen.getByText('Meta customizada')).toBeTruthy();
  expect(screen.queryByText('14 livros lidos em 2026')).toBeNull();
});

test('shows clean empty state with addBook slot when the library is completely empty', () => {
  renderShelves(emptyShelves, { addBook: <button type="button">Adicionar primeiro livro</button> });
  expect(screen.getByRole('heading', { level: 2, name: 'Sua estante ainda está vazia' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Adicionar primeiro livro' })).toBeTruthy();
  expect(screen.queryByRole('region', { name: /Lendo agora/ })).toBeNull();
});

test('shows Em pausa link when paused books exist and formats percent progress cards', () => {
  const percentCard = {
    ...tortoArado,
    reading: {
      readingId: 'reading-p',
      number: 1,
      progress: { kind: 'percent' as const, value: 45 },
      statusChangedAt: '2026-11-18T12:00:00.000Z',
    },
  };
  renderShelves({
    ...fullShelves,
    reading: [percentCard],
    counts: { ...fullShelves.counts, reading: 1, paused: 2 },
  });

  expect(screen.getByRole('link', { name: 'Em pausa (2)' }).getAttribute('href')).toBe('/library/books?shelf=paused');
  expect(screen.getByText('45%')).toBeTruthy();
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('45');
});

test('default renderMenu uses BookMenu options for the card shelf and opens confirmation dialog', async () => {
  const user = renderShelves({ ...fullShelves, reading: [cemAnos], toReadSample: [grandeSertao] });

  await user.click(screen.getByRole('button', { name: 'Mais ações para Grande Sertão: Veredas' }));
  const items = await screen.findAllByRole('menuitem');
  expect(items.map((item) => item.textContent)).toEqual([
    'Começar a ler',
    'Desejados',
    'Lido…',
    'Remover da biblioteca',
  ]);

  await user.click(items[3]);
  expect(await screen.findByRole('alertdialog', { name: 'Remover Grande Sertão: Veredas?' })).toBeTruthy();

  await user.click(screen.getByRole('button', { name: 'Cancelar' }));
  await user.click(screen.getByRole('button', { name: 'Mais ações para Cem Anos de Solidão' }));
  const readingItems = await screen.findAllByRole('menuitem');
  expect(readingItems.map((item) => item.textContent)).toEqual([
    'Em pausa',
    'Abandonei',
    'Lido…',
    'Remover da biblioteca',
  ]);
});

test('uses custom renderMenu when provided', () => {
  renderShelves(
    { ...fullShelves, reading: [tortoArado], toReadSample: [grandeSertao], recentFinished: [] },
    {
      renderMenu: (card) => <button type="button">Menu {card.title}</button>,
    },
  );

  expect(screen.getByRole('button', { name: 'Menu Torto Arado' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Menu Grande Sertão: Veredas' })).toBeTruthy();
});
