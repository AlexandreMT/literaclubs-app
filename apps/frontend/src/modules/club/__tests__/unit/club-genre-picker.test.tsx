import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { GenreDTO } from '@literaclubs/catalog';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import type { ClubActionResult } from '../../data/club.actions';
import { ClubGenrePicker, type ChosenGenre } from '../../components/club-genre-picker.component';

const { searchGenresAction } = vi.hoisted(() => ({
  searchGenresAction: vi.fn<(query: string) => Promise<ClubActionResult<GenreDTO[]>>>(),
}));

vi.mock('@/modules/club/data/club.actions', () => ({ searchGenresAction }));

beforeEach(() => {
  searchGenresAction.mockReset();
});

const genre = (id: string, name: string) => ({ id, name });
const FIVE = [
  genre('g1', 'Literatura brasileira'),
  genre('g2', 'Romance'),
  genre('g3', 'Regionalismo'),
  genre('g4', 'Poesia'),
  genre('g5', 'Ensaio'),
];

function Host({ initial }: { initial: ChosenGenre[] }) {
  const [value, setValue] = useState(initial);
  return <ClubGenrePicker id="genres" value={value} onChange={setValue} />;
}

function renderPicker(initial: ChosenGenre[]) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Host initial={initial} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const input = () => screen.getByRole('combobox', { name: 'Adicionar gênero' }) as HTMLInputElement;

test('the input is disabled with five chips and removing one enables it', async () => {
  const user = renderPicker(FIVE);

  expect(input().disabled).toBe(true);
  await user.click(screen.getByRole('button', { name: 'Remover Romance' }));

  expect(input().disabled).toBe(false);
  expect(screen.queryByText('Romance')).toBeNull();
});

test('suggestions come from the genre search and a pick becomes a chip', async () => {
  searchGenresAction.mockResolvedValue({
    ok: true,
    data: [{ id: 'g2', name: 'Romance' } as GenreDTO, { id: 'g6', name: 'Romance histórico' } as GenreDTO],
  });
  const user = renderPicker([genre('g1', 'Literatura brasileira')]);

  await user.type(input(), 'rom');
  const option = await screen.findByRole('option', { name: 'Romance histórico' });
  await waitFor(() => expect(searchGenresAction).toHaveBeenCalledWith('rom'));
  await user.click(option);

  expect(screen.getByRole('button', { name: 'Remover Romance histórico' })).toBeTruthy();
  expect(input().value).toBe('');
});
