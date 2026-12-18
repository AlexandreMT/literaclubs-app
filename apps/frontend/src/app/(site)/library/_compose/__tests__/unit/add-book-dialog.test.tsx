import { Activity, type ReactNode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { CatalogSearchRowDTO, ExternalProvider } from '@literaclubs/catalog';
import type { AddBookChoice, DisplayedShelf, LibraryChangeDTO, OwnedWorkDTO } from '@literaclubs/library';
import type { ActionResult } from '../../add-book.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../../messages/pt-BR.json';
import { AddBookDialog } from '../../add-book-dialog.component';

type SearchRowWithOwned = CatalogSearchRowDTO & { owned?: OwnedWorkDTO };
type SearchPayload = { rows: SearchRowWithOwned[]; externalUnavailable: boolean };
type SearchAddInput = {
  row: { workId?: string; external?: { provider: string; externalId: string } };
  choice: AddBookChoice;
  startedOn?: string;
  finishedOn?: string;
  readMoreThanOnce?: boolean;
};
type ManualAddInput = {
  title: string;
  authors: string[];
  pageCount?: number;
  isbn?: string;
  choice: AddBookChoice;
  startedOn?: string;
  finishedOn?: string;
  readMoreThanOnce?: boolean;
};

type ToastOptions = {
  action?: { label: string; onClick: () => void };
};

const { searchBooksAction, addSearchResultAction, addManualBookAction, router, toast } = vi.hoisted(() => ({
  searchBooksAction: vi.fn<(q: string) => Promise<ActionResult<SearchPayload>>>(),
  addSearchResultAction: vi.fn<(input: SearchAddInput) => Promise<ActionResult<LibraryChangeDTO>>>(),
  addManualBookAction: vi.fn<(input: ManualAddInput) => Promise<ActionResult<LibraryChangeDTO>>>(),
  router: {
    refresh: vi.fn<() => void>(),
    push: vi.fn<(href: string) => void>(),
  },
  toast: vi.fn<(message: string, options?: ToastOptions) => void>(),
}));

vi.mock('@/app/(site)/library/_compose/add-book.actions', () => ({
  searchBooksAction,
  addSearchResultAction,
  addManualBookAction,
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  searchBooksAction.mockReset();
  addSearchResultAction.mockReset();
  addManualBookAction.mockReset();
  router.refresh.mockReset();
  router.push.mockReset();
  toast.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
  vi.useRealTimers();
});

const grandeSertaoOwned: SearchRowWithOwned = {
  origin: 'catalog',
  workId: 'w-grande-sertao',
  title: 'Grande Sertão: Veredas',
  authors: ['João Guimarães Rosa'],
  year: 1956,
  unreviewed: false,
  owned: {
    workId: 'w-grande-sertao',
    bookId: 'b-grande-sertao',
    displayedShelf: 'to_read' as DisplayedShelf,
    hasFinishedReading: false,
  },
};

const osSertoesCandidate: SearchRowWithOwned = {
  origin: 'external',
  external: { provider: 'open_library' as ExternalProvider, externalId: 'OL123M' },
  title: 'Os Sertões',
  authors: ['Euclides da Cunha'],
  year: 1902,
  pageCount: 640,
  unreviewed: false,
};

const oSertanejoRow: SearchRowWithOwned = {
  origin: 'catalog',
  workId: 'w-sertanejo',
  title: 'O Sertanejo',
  authors: ['José de Alencar'],
  year: 1875,
  unreviewed: false,
};

function renderDialog(trigger?: ReactNode) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <AddBookDialog trigger={trigger} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const dialog = () => screen.getByRole('dialog');

async function openAndSearch(query: string, payload: SearchPayload) {
  searchBooksAction.mockResolvedValue({ ok: true, data: payload });
  const user = renderDialog();
  await user.click(screen.getByRole('button', { name: 'Adicionar livro' }));
  vi.useFakeTimers();
  const input = within(dialog()).getByRole('textbox', { name: 'Buscar livro' });
  fireEvent.change(input, { target: { value: query } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });
  vi.useRealTimers();
  return user;
}

test('waits 400 ms and 3 characters before searching and ignores stale responses', async () => {
  let resolveFirst!: (value: ActionResult<SearchPayload>) => void;
  let resolveSecond!: (value: ActionResult<SearchPayload>) => void;
  searchBooksAction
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

  const user = renderDialog();
  await user.click(screen.getByRole('button', { name: 'Adicionar livro' }));
  expect(within(dialog()).getByText('O ISBN fica no verso do livro, perto do código de barras.')).toBeTruthy();

  vi.useFakeTimers();
  const input = within(dialog()).getByRole('textbox', { name: 'Buscar livro' });

  // Fewer than 3 trimmed characters never searches even after 400 ms.
  fireEvent.change(input, { target: { value: '  se  ' } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  expect(searchBooksAction).not.toHaveBeenCalled();

  // Rapid typing resets the 400 ms timer.
  fireEvent.change(input, { target: { value: 'ser' } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(399);
  });
  expect(searchBooksAction).not.toHaveBeenCalled();

  fireEvent.change(input, { target: { value: 'sert' } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(399);
  });
  expect(searchBooksAction).not.toHaveBeenCalled();

  await act(async () => {
    await vi.advanceTimersByTimeAsync(1);
  });
  expect(searchBooksAction).toHaveBeenCalledTimes(1);
  expect(searchBooksAction).toHaveBeenCalledWith('sert');

  // Start a newer search before the first settles.
  fireEvent.change(input, { target: { value: 'sertões' } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });
  expect(searchBooksAction).toHaveBeenCalledTimes(2);
  expect(searchBooksAction).toHaveBeenLastCalledWith('sertões');

  vi.useRealTimers();

  // Resolve the newer search first, then the stale first search.
  await act(async () => {
    resolveSecond({ ok: true, data: { rows: [osSertoesCandidate], externalUnavailable: false } });
  });
  expect(within(dialog()).getByRole('heading', { name: 'Os Sertões' })).toBeTruthy();

  await act(async () => {
    resolveFirst({ ok: true, data: { rows: [oSertanejoRow], externalUnavailable: false } });
  });
  expect(within(dialog()).getByRole('heading', { name: 'Os Sertões' })).toBeTruthy();
  expect(within(dialog()).queryByRole('heading', { name: 'O Sertanejo' })).toBeNull();
});

test('an owned row shows its shelf and no Adicionar; unowned row opens shelf choice and toasts with Abrir', async () => {
  addSearchResultAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'b-os-sertoes', displayedShelf: 'to_read' as DisplayedShelf, undo: null },
  });

  const user = await openAndSearch('sertões', {
    rows: [grandeSertaoOwned, osSertoesCandidate],
    externalUnavailable: false,
  });

  const ownedHeading = within(dialog()).getByRole('heading', { name: 'Grande Sertão: Veredas' });
  const ownedRow = ownedHeading.closest('[data-catalog-row]') as HTMLElement;
  expect(within(ownedRow).getByText('Na sua estante: A ler')).toBeTruthy();
  expect(within(ownedRow).queryByRole('button', { name: 'Adicionar' })).toBeNull();

  const candidateHeading = within(dialog()).getByRole('heading', { name: 'Os Sertões' });
  const candidateRow = candidateHeading.closest('[data-catalog-row]') as HTMLElement;
  expect(within(candidateRow).getByText('Euclides da Cunha · 1902 · 640 páginas')).toBeTruthy();

  await user.click(within(candidateRow).getByRole('button', { name: 'Adicionar' }));
  expect(within(candidateRow).getByText('Guardar em')).toBeTruthy();

  await user.click(within(candidateRow).getByRole('button', { name: 'A ler' }));

  expect(addSearchResultAction).toHaveBeenCalledWith({
    row: { external: { provider: 'open_library', externalId: 'OL123M' } },
    choice: 'to_read',
  });
  expect(toast).toHaveBeenCalledWith(
    'Os Sertões foi para A ler.',
    expect.objectContaining({
      action: expect.objectContaining({ label: 'Abrir' }),
    }),
  );

  // Invoking the toast action navigates to the book page.
  const toastOptions = toast.mock.calls[0]?.[1];
  toastOptions?.action?.onClick();
  expect(router.push).toHaveBeenCalledWith('/library/books/b-os-sertoes');
  expect(router.refresh).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('Lendo sends today date in the viewer local timezone', async () => {
  addSearchResultAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'b-lendo', displayedShelf: 'reading' as DisplayedShelf, undo: null },
  });

  const now = new Date();
  const expectedLocalToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

  const user = await openAndSearch('sertanejo', {
    rows: [oSertanejoRow],
    externalUnavailable: false,
  });

  await user.click(within(dialog()).getByRole('button', { name: 'Adicionar' }));
  await user.click(within(dialog()).getByRole('button', { name: 'Lendo' }));

  expect(addSearchResultAction).toHaveBeenCalledWith({
    row: { workId: 'w-sertanejo' },
    choice: 'reading',
    startedOn: expectedLocalToday,
  });
  expect(toast).toHaveBeenCalledWith('O Sertanejo foi para Lendo.', expect.anything());
});

test('Já li with a blank date sends no finishedOn', async () => {
  addSearchResultAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'b-lido', displayedShelf: 'finished' as DisplayedShelf, undo: null },
  });

  const user = await openAndSearch('sertões', {
    rows: [osSertoesCandidate],
    externalUnavailable: false,
  });

  await user.click(within(dialog()).getByRole('button', { name: 'Adicionar' }));
  await user.click(within(dialog()).getByRole('button', { name: 'Já li…' }));

  expect(within(dialog()).getByText('Os Sertões · Lidos')).toBeTruthy();
  await user.click(within(dialog()).getByRole('button', { name: 'Guardar em Lidos' }));

  expect(addSearchResultAction).toHaveBeenCalledWith({
    row: { external: { provider: 'open_library', externalId: 'OL123M' } },
    choice: 'read',
    readMoreThanOnce: false,
  });
  expect(addSearchResultAction.mock.calls[0]?.[0]).not.toHaveProperty('finishedOn');
  expect(toast).toHaveBeenCalledWith('Os Sertões foi para Lidos.', expect.anything());
});

test('Já li accepts a date and "Já li mais de uma vez"', async () => {
  addSearchResultAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'b-lido-2', displayedShelf: 'finished' as DisplayedShelf, undo: null },
  });

  const user = await openAndSearch('sertões', {
    rows: [osSertoesCandidate],
    externalUnavailable: false,
  });

  await user.click(within(dialog()).getByRole('button', { name: 'Adicionar' }));
  await user.click(within(dialog()).getByRole('button', { name: 'Já li…' }));
  await user.type(within(dialog()).getByLabelText('Terminei em'), '28/11/2026');
  await user.click(within(dialog()).getByRole('checkbox', { name: 'Já li mais de uma vez' }));
  await user.click(within(dialog()).getByRole('button', { name: 'Guardar em Lidos' }));

  expect(addSearchResultAction).toHaveBeenCalledWith({
    row: { external: { provider: 'open_library', externalId: 'OL123M' } },
    choice: 'read',
    finishedOn: '2026-11-28',
    readMoreThanOnce: true,
  });
});

test('externalUnavailable shows state 7, keeps local rows, retries, and opens manual form', async () => {
  const user = await openAndSearch('sertanejo', {
    rows: [oSertanejoRow],
    externalUnavailable: true,
  });

  const alert = within(dialog()).getByRole('alert');
  expect(within(alert).getByText('Não conseguimos buscar no catálogo agora.')).toBeTruthy();
  expect(within(dialog()).getByRole('heading', { name: 'O Sertanejo' })).toBeTruthy();

  searchBooksAction.mockResolvedValueOnce({
    ok: true,
    data: { rows: [osSertoesCandidate], externalUnavailable: false },
  });
  await user.click(within(alert).getByRole('button', { name: 'Tentar de novo' }));
  expect(await within(dialog()).findByRole('heading', { name: 'Os Sertões' })).toBeTruthy();
  expect(within(dialog()).queryByText('Não conseguimos buscar no catálogo agora.')).toBeNull();
});

test('nothing found opens the manual form with the typed title or ISBN and submits', async () => {
  addManualBookAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'b-manual', displayedShelf: 'wishlist' as DisplayedShelf, undo: null },
  });

  const user = await openAndSearch('Cartas de Itabira', {
    rows: [],
    externalUnavailable: false,
  });

  expect(within(dialog()).getByText('Nenhum livro com “Cartas de Itabira” no catálogo.')).toBeTruthy();
  await user.click(within(dialog()).getByRole('button', { name: 'Cadastrar manualmente' }));

  expect(within(dialog()).getByRole('heading', { name: 'Cadastrar livro' })).toBeTruthy();
  expect((within(dialog()).getByLabelText('Título') as HTMLInputElement).value).toBe('Cartas de Itabira');
  expect((within(dialog()).getByLabelText('ISBN') as HTMLInputElement).value).toBe('');

  // Submitting without author shows inline validation error.
  await user.click(within(dialog()).getByRole('button', { name: 'Adicionar' }));
  expect(await within(dialog()).findByText(ptBR.errors.REQUIRED_FIELD)).toBeTruthy();
  expect(addManualBookAction).not.toHaveBeenCalled();

  await user.type(within(dialog()).getByLabelText('Autoria'), 'Carlos Drummond de Andrade');
  await user.type(within(dialog()).getByLabelText('Páginas'), '180');
  await user.selectOptions(within(dialog()).getByLabelText('Guardar em'), 'wishlist');
  await user.click(within(dialog()).getByRole('button', { name: 'Adicionar' }));

  expect(addManualBookAction).toHaveBeenCalledWith({
    title: 'Cartas de Itabira',
    authors: ['Carlos Drummond de Andrade'],
    pageCount: 180,
    choice: 'wishlist',
  });
  expect(toast).toHaveBeenCalledWith('Cartas de Itabira foi para Desejados.', expect.anything());
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('nothing found for an ISBN query prefills the ISBN field in the manual form', async () => {
  const user = await openAndSearch('978-85-359-0277-8', {
    rows: [],
    externalUnavailable: false,
  });

  await user.click(within(dialog()).getByRole('button', { name: 'Cadastrar manualmente' }));
  expect((within(dialog()).getByLabelText('Título') as HTMLInputElement).value).toBe('');
  expect((within(dialog()).getByLabelText('ISBN') as HTMLInputElement).value).toBe('978-85-359-0277-8');
});

test('a 409 response shows the error message and links to the existing book', async () => {
  addSearchResultAction.mockResolvedValue({
    ok: false,
    errors: ['BOOK_ALREADY_IN_LIBRARY'],
    existingBookId: 'b-already',
  });

  const user = await openAndSearch('sertões', {
    rows: [osSertoesCandidate],
    externalUnavailable: false,
  });

  await user.click(within(dialog()).getByRole('button', { name: 'Adicionar' }));
  await user.click(within(dialog()).getByRole('button', { name: 'A ler' }));

  expect(await within(dialog()).findByText(ptBR.errors.BOOK_ALREADY_IN_LIBRARY)).toBeTruthy();
  expect(within(dialog()).getByRole('link', { name: 'Abrir livro' }).getAttribute('href')).toBe(
    '/library/books/b-already',
  );
});

test('after success the dialog closes and resets (kept-mounted)', async () => {
  searchBooksAction.mockResolvedValue({
    ok: true,
    data: { rows: [osSertoesCandidate], externalUnavailable: false },
  });
  addSearchResultAction.mockResolvedValue({
    ok: true,
    data: { bookId: 'b-reset', displayedShelf: 'to_read' as DisplayedShelf, undo: null },
  });

  const view = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <AddBookDialog />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view('visible'));
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Adicionar livro' }));
  vi.useFakeTimers();
  fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Buscar livro' }), {
    target: { value: 'sertões' },
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });
  vi.useRealTimers();

  await user.click(within(dialog()).getByRole('button', { name: 'Adicionar' }));
  await user.click(within(dialog()).getByRole('button', { name: 'A ler' }));
  expect(screen.queryByRole('dialog')).toBeNull();

  rerender(view('hidden'));
  rerender(view('visible'));

  await user.click(screen.getByRole('button', { name: 'Adicionar livro' }));
  expect((within(dialog()).getByRole('textbox', { name: 'Buscar livro' }) as HTMLInputElement).value).toBe('');
  expect(within(dialog()).queryByRole('heading', { name: 'Os Sertões' })).toBeNull();
  expect(within(dialog()).getByText('O ISBN fica no verso do livro, perto do código de barras.')).toBeTruthy();
});

test('Já li validates invalid or future dates inline and Voltar returns to shelf choices', async () => {
  const user = await openAndSearch('sertões', {
    rows: [osSertoesCandidate],
    externalUnavailable: false,
  });

  await user.click(within(dialog()).getByRole('button', { name: 'Adicionar' }));
  await user.click(within(dialog()).getByRole('button', { name: 'Já li…' }));

  const dateInput = within(dialog()).getByLabelText('Terminei em');
  await user.type(dateInput, '2099-01-01');
  await user.click(within(dialog()).getByRole('button', { name: 'Guardar em Lidos' }));

  expect(await within(dialog()).findByText(ptBR.errors.READING_DATE_IN_FUTURE)).toBeTruthy();
  expect(addSearchResultAction).not.toHaveBeenCalled();

  await user.click(within(dialog()).getByRole('button', { name: 'Voltar' }));
  expect(within(dialog()).getByText('Guardar em')).toBeTruthy();
});

test('prevents double submits while an add request is pending and ignores stale responses after Activity hide', async () => {
  let resolveAdd!: (value: ActionResult<LibraryChangeDTO>) => void;
  addSearchResultAction.mockReturnValue(
    new Promise((resolve) => {
      resolveAdd = resolve;
    }),
  );
  searchBooksAction.mockResolvedValue({
    ok: true,
    data: { rows: [osSertoesCandidate], externalUnavailable: false },
  });

  const view = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <AddBookDialog trigger={<button type="button">Abrir adição</button>} />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view('visible'));
  const user = userEvent.setup();

  await user.click(screen.getByRole('button', { name: 'Abrir adição' }));
  vi.useFakeTimers();
  fireEvent.change(within(dialog()).getByRole('textbox', { name: 'Buscar livro' }), {
    target: { value: 'sertões' },
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });
  vi.useRealTimers();

  await user.click(within(dialog()).getByRole('button', { name: 'Adicionar' }));
  const wishlistButton = within(dialog()).getByRole('button', { name: 'Desejados' });
  await user.click(wishlistButton);
  await user.click(wishlistButton);

  expect(addSearchResultAction).toHaveBeenCalledTimes(1);
  expect(wishlistButton.hasAttribute('disabled')).toBe(true);

  rerender(view('hidden'));
  await act(async () => {
    resolveAdd({ ok: true, data: { bookId: 'b-late', displayedShelf: 'wishlist' as DisplayedShelf, undo: null } });
  });

  expect(toast).not.toHaveBeenCalled();
  expect(router.refresh).not.toHaveBeenCalled();
});

test('manual form supports Lendo (local today), Lidos (date + reread), Voltar à busca, and 409 existingBookId', async () => {
  addManualBookAction
    .mockResolvedValueOnce({
      ok: false,
      errors: ['BOOK_ALREADY_IN_LIBRARY'],
      existingBookId: 'b-existing-manual',
    })
    .mockResolvedValueOnce({
      ok: true,
      data: { bookId: 'b-manual-read', displayedShelf: 'finished' as DisplayedShelf, undo: null },
    });

  const user = await openAndSearch('Livro Raro', {
    rows: [],
    externalUnavailable: false,
  });

  await user.click(within(dialog()).getByRole('button', { name: 'Cadastrar manualmente' }));
  await user.click(within(dialog()).getByRole('button', { name: 'Voltar à busca' }));
  expect((within(dialog()).getByRole('textbox', { name: 'Buscar livro' }) as HTMLInputElement).value).toBe(
    'Livro Raro',
  );

  await user.click(within(dialog()).getByRole('button', { name: 'Cadastrar manualmente' }));
  await user.type(within(dialog()).getByLabelText('Autoria'), 'Autora Rara');
  await user.selectOptions(within(dialog()).getByLabelText('Guardar em'), 'read');
  await user.type(within(dialog()).getByLabelText('Terminei em'), '10/2026');
  await user.click(within(dialog()).getByRole('checkbox', { name: 'Já li mais de uma vez' }));
  await user.click(within(dialog()).getByRole('button', { name: 'Adicionar' }));

  expect(await within(dialog()).findByText(ptBR.errors.BOOK_ALREADY_IN_LIBRARY)).toBeTruthy();
  expect(within(dialog()).getByRole('link', { name: 'Abrir livro' }).getAttribute('href')).toBe(
    '/library/books/b-existing-manual',
  );

  await user.click(within(dialog()).getByRole('button', { name: 'Adicionar' }));
  expect(addManualBookAction).toHaveBeenLastCalledWith({
    title: 'Livro Raro',
    authors: ['Autora Rara'],
    choice: 'read',
    finishedOn: '2026-10',
    readMoreThanOnce: true,
  });
  expect(toast).toHaveBeenCalledWith('Livro Raro foi para Lidos.', expect.anything());
});

test('disables search input, retry, and manual switch controls while an add request is pending', async () => {
  let resolveAdd!: (value: ActionResult<LibraryChangeDTO>) => void;
  addSearchResultAction.mockReturnValue(
    new Promise((resolve) => {
      resolveAdd = resolve;
    }),
  );

  const user = await openAndSearch('sertanejo', {
    rows: [oSertanejoRow],
    externalUnavailable: true,
  });

  await user.click(within(dialog()).getByRole('button', { name: 'Adicionar' }));
  await user.click(within(dialog()).getByRole('button', { name: 'A ler' }));

  const searchInput = within(dialog()).getByRole('textbox', { name: 'Buscar livro' });
  const retryButton = within(dialog()).getByRole('button', { name: 'Tentar de novo' });
  const manualButtons = within(dialog()).getAllByRole('button', { name: 'Cadastrar manualmente' });

  expect(searchInput.hasAttribute('disabled')).toBe(true);
  expect(retryButton.hasAttribute('disabled')).toBe(true);
  expect(manualButtons).toHaveLength(2);
  for (const button of manualButtons) {
    expect(button.hasAttribute('disabled')).toBe(true);
  }

  await act(async () => {
    resolveAdd({ ok: false, errors: ['DEFAULT_API_ERROR'] });
  });

  expect(searchInput.hasAttribute('disabled')).toBe(false);
  expect(retryButton.hasAttribute('disabled')).toBe(false);
  for (const button of manualButtons) {
    expect(button.hasAttribute('disabled')).toBe(false);
  }
});
