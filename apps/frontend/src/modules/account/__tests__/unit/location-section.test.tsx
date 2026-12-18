import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { MyProfileDTO } from '@literaclubs/account';
import type { ActionResult } from '../../data/profile.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { LocationSection } from '../../components/location-section.component';
import { helena } from '../mock/profile.mock';

const { updateLocationAction, onSaved } = vi.hoisted(() => ({
  updateLocationAction:
    vi.fn<(input: { countryCode: string; city: string; languages: string[] }) => Promise<ActionResult<MyProfileDTO>>>(),
  onSaved: vi.fn<(profile: MyProfileDTO, section: string) => void>(),
}));

vi.mock('@/modules/account/data/profile.actions', () => ({ updateLocationAction }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  updateLocationAction.mockReset();
  onSaved.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

const TEN_LANGUAGES = ['pt', 'es', 'en', 'fr', 'de', 'it', 'ja', 'ru', 'nl', 'sv'];

function renderOpen(profile: MyProfileDTO = helena) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <LocationSection
        profile={profile}
        openSection="location"
        pendingTarget={null}
        onOpen={vi.fn()}
        onClose={vi.fn()}
        onDirtyChange={vi.fn()}
        onKeepEditing={vi.fn()}
        onSaved={onSaved}
      />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const languages = () => screen.getByRole('group', { name: 'Idiomas' });

test('opens with the saved country, city and languages', () => {
  renderOpen();
  expect((screen.getByRole('combobox', { name: 'País' }) as HTMLSelectElement).value).toBe('BR');
  expect(screen.getByRole('option', { name: 'Não informar' })).toBeTruthy();
  expect((screen.getByRole('textbox', { name: 'Cidade' }) as HTMLInputElement).value).toBe('Belo Horizonte');
  expect(within(languages()).getByText('Português')).toBeTruthy();
  expect(within(languages()).getByText('Espanhol')).toBeTruthy();
});

test('adds a language from the suggestions by its pt-BR name and removes it with its chip', async () => {
  updateLocationAction.mockResolvedValue({ ok: true, data: { ...helena, languages: ['es', 'fr'] } });
  const user = renderOpen();
  await user.click(within(languages()).getByRole('combobox', { name: 'Adicionar língua' }));
  await user.type(screen.getByPlaceholderText('Filtrar...'), 'franc');
  await user.click(screen.getByRole('button', { name: 'Francês' }));
  expect(within(languages()).getByText('Francês')).toBeTruthy();

  await user.click(within(languages()).getByRole('button', { name: 'Remover português' }));
  expect(within(languages()).queryByText('Português')).toBeNull();

  await user.click(screen.getByRole('button', { name: 'Salvar' }));
  expect(updateLocationAction).toHaveBeenCalledWith({
    countryCode: 'BR',
    city: 'Belo Horizonte',
    languages: ['es', 'fr'],
  });
  expect(onSaved).toHaveBeenCalledWith({ ...helena, languages: ['es', 'fr'] }, 'Onde e em que línguas');
});

test('does not offer a language already chosen; the 11th cannot be added', async () => {
  const user = renderOpen();
  await user.click(within(languages()).getByRole('combobox', { name: 'Adicionar língua' }));
  await user.type(screen.getByPlaceholderText('Filtrar...'), 'portug');
  expect(screen.queryByRole('button', { name: 'Português' })).toBeNull();
  expect(screen.getByText('Nenhum item encontrado.')).toBeTruthy();
});

test('with ten languages the picker is closed to more', () => {
  renderOpen({ ...helena, languages: TEN_LANGUAGES });
  expect(within(languages()).getAllByRole('button', { name: /^Remover / })).toHaveLength(10);
  expect(within(languages()).getByRole('combobox', { name: 'Adicionar língua' }).hasAttribute('disabled')).toBe(true);
});

test('clearing every field sends empty values, which the API reads as "clear"', async () => {
  updateLocationAction.mockResolvedValue({
    ok: true,
    data: { ...helena, countryCode: null, city: null, languages: [] },
  });
  const user = renderOpen();
  await user.selectOptions(screen.getByRole('combobox', { name: 'País' }), 'Não informar');
  await user.clear(screen.getByRole('textbox', { name: 'Cidade' }));
  await user.click(within(languages()).getByRole('button', { name: 'Remover português' }));
  await user.click(within(languages()).getByRole('button', { name: 'Remover espanhol' }));
  await user.click(screen.getByRole('button', { name: 'Salvar' }));

  expect(updateLocationAction).toHaveBeenCalledWith({ countryCode: '', city: '', languages: [] });
});

test('server codes land on their fields', async () => {
  updateLocationAction.mockResolvedValue({ ok: false, errors: ['CITY_TOO_LONG', 'TOO_MANY_LANGUAGES'] });
  const user = renderOpen();
  await user.click(screen.getByRole('button', { name: 'Salvar' }));

  expect(await screen.findByText('O nome da cidade passa de 100 caracteres.')).toBeTruthy();
  expect(screen.getByRole('textbox', { name: 'Cidade' }).getAttribute('aria-invalid')).toBe('true');
  expect(within(languages()).getByText('Escolha até 10 línguas.')).toBeTruthy();
  expect(onSaved).not.toHaveBeenCalled();
});

test('after a pick, "Adicionar língua" opens again unfiltered', async () => {
  const user = renderOpen();
  await user.click(within(languages()).getByRole('combobox', { name: 'Adicionar língua' }));
  await user.type(screen.getByPlaceholderText('Filtrar...'), 'franc');
  await user.click(screen.getByRole('button', { name: 'Francês' }));

  await user.click(within(languages()).getByRole('combobox', { name: 'Adicionar língua' }));
  expect((screen.getByPlaceholderText('Filtrar...') as HTMLInputElement).value).toBe('');
  expect(screen.getByRole('button', { name: 'Alemão' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Francês' })).toBeNull();
});
