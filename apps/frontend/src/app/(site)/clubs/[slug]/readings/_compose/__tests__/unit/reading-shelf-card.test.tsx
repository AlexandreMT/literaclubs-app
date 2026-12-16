import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../../../../../messages/pt-BR.json';
import { fetchShelfStatus } from '@/modules/library/data/library-api.client';
import { addSearchResultAction } from '@/app/(site)/library/_compose/add-book.actions';
import { ReadingShelfCard } from '../../reading-shelf-card.component';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@/modules/library/data/library-api.client', () => ({ fetchShelfStatus: vi.fn() }));
vi.mock('@/app/(site)/library/_compose/add-book.actions', () => ({ addSearchResultAction: vi.fn() }));

const shelfStatus = vi.mocked(fetchShelfStatus);
const addBook = vi.mocked(addSearchResultAction);

beforeEach(() => {
  shelfStatus.mockReset();
  addBook.mockReset();
  refresh.mockReset();
});

async function renderCard() {
  const ui = await ReadingShelfCard({ workId: 'work-bras-cubas' });
  return render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      {ui}
    </NextIntlClientProvider>,
  );
}

test('a book on the shelf shows its status, percent and the link to update the page', async () => {
  shelfStatus.mockResolvedValue({
    ok: true,
    data: {
      bookId: 'book-7',
      displayedShelf: 'reading',
      reading: { status: 'reading', progressPercent: 41, updatedAt: '2026-12-15T13:00:00.000Z' },
    } as never,
  });

  await renderCard();

  expect(shelfStatus).toHaveBeenCalledWith('work-bras-cubas');
  expect(screen.getByText('Na sua estante')).toBeTruthy();
  expect(screen.getByText('Lendo · 41%')).toBeTruthy();
  expect(screen.getByText('Atualizado em 15 de dezembro')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Atualizar página' }).getAttribute('href')).toBe('/library/books/book-7');
});

test('a book outside the library offers "Adicionar à estante", which adds it to read', async () => {
  shelfStatus.mockResolvedValue({ ok: true, data: null });
  addBook.mockResolvedValue({ ok: true, data: {} as never });

  await renderCard();
  await userEvent.click(screen.getByRole('button', { name: 'Adicionar à estante' }));

  expect(addBook).toHaveBeenCalledWith({ row: { workId: 'work-bras-cubas' }, choice: 'to_read' });
  expect(refresh).toHaveBeenCalledTimes(1);
});

test('a failed add shows the translated error', async () => {
  shelfStatus.mockResolvedValue({ ok: true, data: null });
  addBook.mockResolvedValue({ ok: false, errors: ['WORK_NOT_FOUND'] });

  await renderCard();
  await userEvent.click(screen.getByRole('button', { name: 'Adicionar à estante' }));

  expect((await screen.findByRole('alert')).textContent).not.toBe('');
  expect(refresh).not.toHaveBeenCalled();
});

test('a failed shelf call renders nothing', async () => {
  shelfStatus.mockResolvedValue({ ok: false, status: 503, errors: ['DEFAULT_API_ERROR'], details: [] });
  const { container } = await renderCard();
  expect(container.textContent).toBe('');
});
