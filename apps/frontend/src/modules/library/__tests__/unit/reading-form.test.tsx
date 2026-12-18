import { Activity, type ReactNode } from 'react';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { EditionFormat, EditionSummaryDTO } from '@literaclubs/catalog';
import type {
  BookPageReadingDTO,
  DisplayedShelf,
  LibraryChangeDTO,
  ReadingStatus,
  Visibility,
} from '@literaclubs/library';
import type { ActionResult, UpdateReadingRequest } from '../../data/library.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ReadingForm, type EditionPickerActions } from '../../components/reading-form.component';

const { updateReadingAction, deleteReadingAction, router, toast } = vi.hoisted(() => ({
  updateReadingAction:
    vi.fn<(readingId: string, patch: UpdateReadingRequest) => Promise<ActionResult<LibraryChangeDTO>>>(),
  deleteReadingAction: vi.fn<(readingId: string) => Promise<ActionResult<LibraryChangeDTO>>>(),
  router: { refresh: vi.fn<() => void>() },
  toast: Object.assign(vi.fn<(message: string) => void>(), { error: vi.fn<(message: string) => void>() }),
}));

vi.mock('@/modules/library/data/library.actions', () => ({
  updateReadingAction,
  deleteReadingAction,
}));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));

const BOOK_ID = 'book-1';
const WORK_ID = 'work-1';
const EDITION_1 = 'ed-1';
const EDITION_2 = 'ed-2';
const EDITION_3 = 'ed-3';

const editionsList: EditionSummaryDTO[] = [
  {
    editionId: EDITION_1,
    workId: WORK_ID,
    title: 'Cem Anos de Solidão',
    publisherName: 'Record',
    publishedOn: '2021',
    pageCount: 448,
    format: 'physical' as EditionFormat,
    isDefault: true,
    unreviewed: false,
  },
  {
    editionId: EDITION_2,
    workId: WORK_ID,
    title: 'Cem Anos de Solidão',
    publisherName: 'Record',
    publishedOn: '2019',
    pageCount: 400,
    format: 'physical' as EditionFormat,
    isDefault: false,
    unreviewed: false,
  },
];

const importedEdition: EditionSummaryDTO = {
  editionId: EDITION_3,
  workId: WORK_ID,
  title: 'Cem Anos de Solidão',
  isbn13: '9788501012074',
  publisherName: 'Record Especial',
  publishedOn: '2024',
  pageCount: 480,
  format: 'physical' as EditionFormat,
  isDefault: false,
  unreviewed: false,
};

const baseReading: BookPageReadingDTO = {
  readingId: 'reading-1',
  number: 1,
  status: 'reading' as ReadingStatus,
  editionId: EDITION_1,
  totalPages: 448,
  startedOn: '2026-11-12',
  progress: { kind: 'page', value: 112 },
  ratingVisibility: 'private' as Visibility,
  isUndated: false,
};

let loadMock: ReturnType<typeof vi.fn<(workId: string) => Promise<ActionResult<EditionSummaryDTO[]>>>>;
let importByIsbnMock: ReturnType<
  typeof vi.fn<(isbn: string, workId: string) => Promise<ActionResult<EditionSummaryDTO>>>
>;
let onCancelMock: ReturnType<typeof vi.fn<() => void>>;
let onSavedMock: ReturnType<typeof vi.fn<() => void>>;
let onDeletedMock: ReturnType<typeof vi.fn<() => void>>;

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  updateReadingAction.mockReset();
  deleteReadingAction.mockReset();
  router.refresh.mockReset();
  toast.mockReset();
  toast.error.mockReset();

  loadMock = vi.fn<(workId: string) => Promise<ActionResult<EditionSummaryDTO[]>>>().mockResolvedValue({
    ok: true,
    data: editionsList,
  });
  importByIsbnMock = vi
    .fn<(isbn: string, workId: string) => Promise<ActionResult<EditionSummaryDTO>>>()
    .mockResolvedValue({ ok: true, data: importedEdition });
  onCancelMock = vi.fn<() => void>();
  onSavedMock = vi.fn<() => void>();
  onDeletedMock = vi.fn<() => void>();

  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-08T12:00:00Z'));
});

afterEach(() => {
  document.documentElement.lang = '';
  vi.useRealTimers();
});

function renderForm(overrides?: {
  reading?: BookPageReadingDTO;
  editionPicker?: EditionPickerActions;
  clubField?: ReactNode;
}) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ReadingForm
        bookId={BOOK_ID}
        workId={WORK_ID}
        reading={overrides?.reading ?? baseReading}
        editionPicker={overrides?.editionPicker ?? { load: loadMock, importByIsbn: importByIsbnMock }}
        clubField={overrides?.clubField}
        onCancel={onCancelMock}
        onSaved={onSavedMock}
        onDeleted={onDeletedMock}
      />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

test('page progress above total pages is refused before sending', async () => {
  const user = renderForm();
  await vi.waitFor(() => expect(loadMock).toHaveBeenCalledWith(WORK_ID));

  const pageInput = screen.getByLabelText('Página atual');
  await user.clear(pageInput);
  await user.type(pageInput, '500');
  await user.click(screen.getByRole('button', { name: 'Salvar' }));

  expect(await screen.findByText(ptBR.errors.PROGRESS_PAGE_OVER_TOTAL)).toBeTruthy();
  expect(updateReadingAction).not.toHaveBeenCalled();
});

test('the edition picker shows the work’s editions and "Outra edição…" by ISBN', async () => {
  const user = renderForm();
  await screen.findByRole('option', { name: 'Record · 2021 · 448 p.' });

  const editionSelect = screen.getByLabelText('Edição') as HTMLSelectElement;
  expect(Array.from(editionSelect.options).map((opt) => opt.textContent)).toEqual([
    'Não especificada',
    'Record · 2021 · 448 p.',
    'Record · 2019 · 400 p.',
    'Outra edição…',
  ]);
  expect(editionSelect.value).toBe(EDITION_1);

  await user.selectOptions(editionSelect, EDITION_2);
  expect((screen.getByLabelText('Total de páginas') as HTMLInputElement).value).toBe('400');

  await user.selectOptions(editionSelect, '__other__');
  const isbnInput = screen.getByLabelText('Buscar por ISBN');
  await user.type(isbnInput, '978-85-01-01207-4');
  await user.click(screen.getByRole('button', { name: 'Buscar' }));

  await vi.waitFor(() => {
    expect(importByIsbnMock).toHaveBeenCalledWith('978-85-01-01207-4', WORK_ID);
    expect(editionSelect.value).toBe(EDITION_3);
    expect((screen.getByLabelText('Total de páginas') as HTMLInputElement).value).toBe('480');
  });

  updateReadingAction.mockResolvedValue({
    ok: true,
    data: { bookId: BOOK_ID, displayedShelf: 'reading' as DisplayedShelf, undo: null },
  });
  await user.click(screen.getByRole('button', { name: 'Salvar' }));

  await vi.waitFor(() => {
    expect(updateReadingAction).toHaveBeenCalledWith('reading-1', {
      editionId: EDITION_3,
      totalPages: 480,
      startedOn: '2026-11-12',
      progress: { kind: 'page', value: 112 },
    });
    expect(onSavedMock).toHaveBeenCalledTimes(1);
    expect(router.refresh).toHaveBeenCalledTimes(1);
  });
});

test('shows EDITION_NOT_OF_WORK when ISBN belongs to another work and supports percent mode and clubField slot', async () => {
  importByIsbnMock.mockResolvedValueOnce({ ok: false, errors: ['EDITION_NOT_OF_WORK'] });
  updateReadingAction.mockResolvedValue({
    ok: true,
    data: { bookId: BOOK_ID, displayedShelf: 'reading' as DisplayedShelf, undo: null },
  });

  const user = renderForm({
    clubField: <div data-testid="club-slot">Clube slot</div>,
  });
  await vi.waitFor(() => expect(loadMock).toHaveBeenCalled());

  expect(screen.getByTestId('club-slot')).toBeTruthy();

  const editionSelect = screen.getByLabelText('Edição') as HTMLSelectElement;
  await user.selectOptions(editionSelect, '__other__');
  await user.type(screen.getByLabelText('Buscar por ISBN'), '9788501012074');
  await user.click(screen.getByRole('button', { name: 'Buscar' }));

  expect(await screen.findByText(ptBR.errors.EDITION_NOT_OF_WORK)).toBeTruthy();

  await user.selectOptions(editionSelect, EDITION_1);
  await user.click(screen.getByRole('button', { name: 'Porcentagem' }));
  const pctInput = screen.getByLabelText('Porcentagem');
  await user.clear(pctInput);
  await user.type(pctInput, '65');

  const totalInput = screen.getByLabelText('Total de páginas');
  await user.clear(totalInput);
  await user.type(totalInput, '452');

  await user.click(screen.getByRole('button', { name: 'Salvar' }));

  await vi.waitFor(() => {
    expect(updateReadingAction).toHaveBeenCalledWith('reading-1', {
      totalPages: 452,
      startedOn: '2026-11-12',
      progress: { kind: 'percent', value: 65 },
    });
  });
});

test('Excluir esta leitura opens confirmation dialog and calls deleteReadingAction', async () => {
  deleteReadingAction.mockResolvedValue({
    ok: true,
    data: { bookId: BOOK_ID, displayedShelf: 'to_read' as DisplayedShelf, undo: null },
  });

  const user = renderForm({
    reading: { ...baseReading, number: 2 },
  });

  await user.click(screen.getByRole('button', { name: 'Excluir esta leitura' }));
  const dlg = await screen.findByRole('alertdialog', { name: 'Excluir a 2ª leitura?' });
  expect(within(dlg).getByText(/segunda leitura/)).toBeTruthy();

  await user.click(within(dlg).getByRole('button', { name: 'Excluir leitura' }));

  await vi.waitFor(() => {
    expect(deleteReadingAction).toHaveBeenCalledWith('reading-1');
    expect(onDeletedMock).toHaveBeenCalledTimes(1);
    expect(toast).toHaveBeenCalledWith(ptBR.library.book.form.deleteConfirm.deleted);
  });
});

test('refuses invalid dates and ignores stale save response after <Activity> hide', async () => {
  let resolveSave!: (value: ActionResult<LibraryChangeDTO>) => void;
  updateReadingAction.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveSave = resolve;
    }),
  );

  const view = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <ReadingForm
          bookId={BOOK_ID}
          workId={WORK_ID}
          reading={{ ...baseReading, status: 'finished' as ReadingStatus, finishedOn: '2026-11-30' }}
          editionPicker={{ load: loadMock, importByIsbn: importByIsbnMock }}
          onCancel={onCancelMock}
          onSaved={onSavedMock}
          onDeleted={onDeletedMock}
        />
      </Activity>
    </NextIntlClientProvider>
  );

  const { rerender } = render(view('visible'));
  const user = userEvent.setup();
  await vi.waitFor(() => expect(loadMock).toHaveBeenCalled());

  const finishInput = screen.getByLabelText('Terminei em');
  await user.clear(finishInput);
  await user.type(finishInput, '01/11/2026');
  await user.click(screen.getByRole('button', { name: 'Salvar' }));
  expect(await screen.findByText(ptBR.errors.READING_DATES_OUT_OF_ORDER)).toBeTruthy();
  expect(updateReadingAction).not.toHaveBeenCalled();

  await user.clear(finishInput);
  await user.type(finishInput, '05/12/2026');
  await user.click(screen.getByRole('button', { name: 'Salvar' }));
  expect(updateReadingAction).toHaveBeenCalledTimes(1);

  rerender(view('hidden'));
  await act(async () => {
    resolveSave({
      ok: true,
      data: { bookId: BOOK_ID, displayedShelf: 'finished' as DisplayedShelf, undo: null },
    });
  });
  expect(onSavedMock).not.toHaveBeenCalled();
  expect(router.refresh).not.toHaveBeenCalled();
});
