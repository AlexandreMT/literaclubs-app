import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import { changeBookAction } from '@/modules/club/data/club-reading.actions';
import ptBR from '../../../../../../../../../messages/pt-BR.json';
import type { ClubBookSearchProps } from '../../club-book-search.component';
import { ChangeBookDialog } from '../../change-book-dialog.component';

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/modules/club/data/club-reading.actions', () => ({ changeBookAction: vi.fn() }));
vi.mock('../../club-book-search.component', () => ({
  ClubBookSearch: ({ onPick }: ClubBookSearchProps) => (
    <button
      type="button"
      onClick={() =>
        void onPick({
          workId: 'work-short',
          editionId: null,
          title: 'O Alienista',
          authors: ['Machado de Assis'],
          coverUrl: null,
          pageCount: 200,
        })
      }
    >
      pick
    </button>
  ),
}));

const changeBook = vi.mocked(changeBookAction);

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  changeBook.mockReset();
  router.refresh.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

function renderDialog() {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ChangeBookDialog
        clubSlug="classicos-de-domingo"
        readingSlug="memorias-postumas"
        readingUpdatedAt="2026-12-16T14:03:21.512Z"
      />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

test('"Trocar livro" opens the search and changes the book to the one picked, sending the reading version', async () => {
  changeBook.mockResolvedValue({ ok: true, data: null });
  const user = renderDialog();

  await user.click(screen.getByRole('button', { name: 'Trocar livro' }));
  const dialog = screen.getByRole('dialog', { name: 'Trocar livro' });
  await user.click(within(dialog).getByRole('button', { name: 'pick' }));

  expect(changeBook).toHaveBeenCalledWith('classicos-de-domingo', 'memorias-postumas', {
    workId: 'work-short',
    editionId: null,
    expectedUpdatedAt: '2026-12-16T14:03:21.512Z',
  });
  expect(router.refresh).toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('a book shorter than the stages shows the page limit in the dialog', async () => {
  changeBook.mockResolvedValue({
    ok: false,
    errors: ['CLUB_READING_PAGE_BEYOND_END'],
    details: [{ stage: 3, totalPages: 200 }],
  });
  const user = renderDialog();

  await user.click(screen.getByRole('button', { name: 'Trocar livro' }));
  const dialog = screen.getByRole('dialog', { name: 'Trocar livro' });
  await user.click(within(dialog).getByRole('button', { name: 'pick' }));

  expect(await within(dialog).findByText('Este livro tem 200 páginas. A etapa pode ir até a página 200.')).toBeTruthy();
  expect(router.refresh).not.toHaveBeenCalled();
});
