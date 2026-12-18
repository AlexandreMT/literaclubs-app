import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { CatalogSearchRowDTO, ExternalProvider } from '@literaclubs/catalog';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../../../../messages/pt-BR.json';
import { addManualBookAction, importCandidateAction, searchCatalogAction } from '../../club-book-search.actions';
import { ClubBookSearch } from '../../club-book-search.component';

vi.mock('../../club-book-search.actions', () => ({
  searchCatalogAction: vi.fn(),
  importCandidateAction: vi.fn(),
  addManualBookAction: vi.fn(),
}));

const search = vi.mocked(searchCatalogAction);
const importCandidate = vi.mocked(importCandidateAction);
const addManual = vi.mocked(addManualBookAction);
const onPick = vi.fn();

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  search.mockReset();
  importCandidate.mockReset();
  addManual.mockReset();
  onPick.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
  vi.useRealTimers();
});

const catalogRow: CatalogSearchRowDTO = {
  origin: 'catalog',
  workId: 'work-bras-cubas',
  title: 'Memórias Póstumas de Brás Cubas',
  authors: ['Machado de Assis'],
  year: 1881,
  coverUrl: 'https://covers.example/bras-cubas.jpg',
  pageCount: 368,
  unreviewed: false,
};

const candidateRow: CatalogSearchRowDTO = {
  origin: 'external',
  external: { provider: 'open_library' as ExternalProvider, externalId: 'OL123M' },
  title: 'Memórias Póstumas de Brás Cubas (edição comentada)',
  authors: ['Machado de Assis'],
  year: 2019,
  pageCount: 412,
  unreviewed: false,
};

function renderSearch() {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubBookSearch onPick={onPick} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

async function type(value: string) {
  vi.useFakeTimers();
  fireEvent.change(screen.getByRole('textbox', { name: 'Buscar livro' }), { target: { value } });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });
  vi.useRealTimers();
}

test('two characters search nothing; three search after 400 ms', async () => {
  search.mockResolvedValue({ ok: true, data: { rows: [catalogRow], externalUnavailable: false } });
  renderSearch();

  await type('me');
  expect(search).not.toHaveBeenCalled();

  await type('mem');
  expect(search).toHaveBeenCalledWith('mem');
  expect(await screen.findByText('Memórias Póstumas de Brás Cubas')).toBeTruthy();
});

test('choosing a catalog row picks its work without calling the server again', async () => {
  search.mockResolvedValue({ ok: true, data: { rows: [catalogRow], externalUnavailable: false } });
  const user = renderSearch();
  await type('memórias póstumas');

  await user.click(await screen.findByRole('button', { name: 'Escolher Memórias Póstumas de Brás Cubas' }));

  expect(importCandidate).not.toHaveBeenCalled();
  expect(onPick).toHaveBeenCalledWith({
    workId: 'work-bras-cubas',
    editionId: null,
    title: 'Memórias Póstumas de Brás Cubas',
    authors: ['Machado de Assis'],
    coverUrl: 'https://covers.example/bras-cubas.jpg',
    pageCount: 368,
  });
});

test('choosing an external candidate imports it first', async () => {
  search.mockResolvedValue({ ok: true, data: { rows: [candidateRow], externalUnavailable: false } });
  const picked = {
    workId: 'work-new',
    editionId: 'edition-new',
    title: candidateRow.title,
    authors: candidateRow.authors,
    coverUrl: null,
    pageCount: 412,
  };
  importCandidate.mockResolvedValue({ ok: true, data: picked });
  const user = renderSearch();
  await type('memórias póstumas');

  await user.click(await screen.findByRole('button', { name: `Escolher ${candidateRow.title}` }));

  expect(importCandidate).toHaveBeenCalledWith(candidateRow);
  expect(onPick).toHaveBeenCalledWith(picked);
});

test('a failed import shows its message and picks nothing', async () => {
  search.mockResolvedValue({ ok: true, data: { rows: [candidateRow], externalUnavailable: false } });
  importCandidate.mockResolvedValue({ ok: false, errors: ['CLUB_READING_BOOK_NOT_FOUND'] });
  const user = renderSearch();
  await type('memórias póstumas');

  await user.click(await screen.findByRole('button', { name: `Escolher ${candidateRow.title}` }));

  expect(await screen.findByText('Não encontramos este livro no catálogo.')).toBeTruthy();
  expect(onPick).not.toHaveBeenCalled();
});

test('nothing found opens the manual form, which registers the book and picks it', async () => {
  search.mockResolvedValue({ ok: true, data: { rows: [], externalUnavailable: false } });
  const picked = {
    workId: 'work-manual',
    editionId: 'edition-manual',
    title: 'Contos Fluminenses',
    authors: ['Machado de Assis'],
    coverUrl: null,
    pageCount: 240,
  };
  addManual.mockResolvedValue({ ok: true, data: picked });
  const user = renderSearch();
  await type('Contos Fluminenses');

  await user.click(await screen.findByRole('button', { name: 'Cadastrar manualmente' }));
  expect((screen.getByLabelText('Título') as HTMLInputElement).value).toBe('Contos Fluminenses');
  await user.type(screen.getByLabelText('Autoria'), 'Machado de Assis');
  await user.type(screen.getByLabelText('Páginas'), '240');
  await user.click(screen.getByRole('button', { name: 'Adicionar' }));

  expect(addManual).toHaveBeenCalledWith({
    title: 'Contos Fluminenses',
    authors: ['Machado de Assis'],
    pageCount: 240,
  });
  expect(onPick).toHaveBeenCalledWith(picked);
});
