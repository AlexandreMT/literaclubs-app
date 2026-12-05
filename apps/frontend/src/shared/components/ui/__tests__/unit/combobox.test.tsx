import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { expect, test, vi } from 'vitest';
import ptBR from '../../../../../../messages/pt-BR.json';
import { Combobox } from '../../combobox';

const OPTIONS = [
  { value: '5', label: 'Cinco' },
  { value: '10', label: 'Dez' },
  { value: '20', label: 'Vinte' },
];

function renderCombobox(onChange = vi.fn<(value: string) => void>()) {
  render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <Combobox options={OPTIONS} onChange={onChange} aria-label="Quantidade" />
    </NextIntlClientProvider>,
  );
  return { user: userEvent.setup(), onChange };
}

test('picking an option clears the filter for the next opening', async () => {
  const { user, onChange } = renderCombobox();
  await user.click(screen.getByRole('combobox', { name: 'Quantidade' }));
  await user.type(screen.getByPlaceholderText('Filtrar...'), 'vin');
  expect(screen.queryByRole('button', { name: 'Dez' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Vinte' }));
  expect(onChange).toHaveBeenCalledWith('20');

  await user.click(screen.getByRole('combobox', { name: 'Quantidade' }));
  expect((screen.getByPlaceholderText('Filtrar...') as HTMLInputElement).value).toBe('');
  expect(screen.getAllByRole('button', { name: /Cinco|Dez|Vinte/ })).toHaveLength(3);
});

test('closing without a pick also clears the filter', async () => {
  const { user, onChange } = renderCombobox();
  await user.click(screen.getByRole('combobox', { name: 'Quantidade' }));
  await user.type(screen.getByPlaceholderText('Filtrar...'), 'dez');
  await user.keyboard('{Escape}');
  expect(screen.queryByPlaceholderText('Filtrar...')).toBeNull();

  await user.click(screen.getByRole('combobox', { name: 'Quantidade' }));
  expect((screen.getByPlaceholderText('Filtrar...') as HTMLInputElement).value).toBe('');
  expect(onChange).not.toHaveBeenCalled();
});

test('a disabled combobox does not open', async () => {
  render(
    <NextIntlClientProvider locale="pt-BR" messages={ptBR}>
      <Combobox options={OPTIONS} aria-label="Quantidade" disabled />
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('combobox', { name: 'Quantidade' }));
  expect(screen.queryByPlaceholderText('Filtrar...')).toBeNull();
});
