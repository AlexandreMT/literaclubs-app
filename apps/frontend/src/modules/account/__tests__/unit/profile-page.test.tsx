import { Activity, type ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { MyProfileDTO } from '@literaclubs/account';
import type { ActionResult } from '../../data/profile.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ProfilePage } from '../../components/profile-page.component';
import { HELENA_BIO, helena } from '../mock/profile.mock';

const { updateAboutAction, updateLocationAction, toast } = vi.hoisted(() => ({
  updateAboutAction: vi.fn<(input: { name: string; bio: string }) => Promise<ActionResult<MyProfileDTO>>>(),
  updateLocationAction:
    vi.fn<(input: { countryCode: string; city: string; languages: string[] }) => Promise<ActionResult<MyProfileDTO>>>(),
  toast: { success: vi.fn<(message: string) => void>(), error: vi.fn<(message: string) => void>() },
}));

vi.mock('@/modules/account/data/profile.actions', () => ({ updateAboutAction, updateLocationAction }));
vi.mock('sonner', () => ({ toast }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  updateAboutAction.mockReset();
  updateLocationAction.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

function renderPage(profile: MyProfileDTO = helena) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ProfilePage profile={profile} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const about = () => screen.getByRole('region', { name: 'Sobre você' });
const location = () => screen.getByRole('region', { name: 'Onde e em que línguas' });
const editIn = (section: HTMLElement) => within(section).getByRole('button', { name: 'Editar' });
const pendingQuestion = 'Salvar o que mudou em “Sobre você”?';

test('renders the identity with initials, name and place, without photo or public-profile links', () => {
  renderPage();
  expect(screen.getByRole('img', { name: 'Capa' })).toBeTruthy();
  expect(screen.getByText('HD')).toBeTruthy();
  expect(screen.getByText('Helena Duarte')).toBeTruthy();
  // Once under the name, once in the location summary.
  expect(screen.getAllByText('Belo Horizonte, Brasil')).toHaveLength(2);
  expect(screen.queryAllByRole('link')).toHaveLength(0);
  expect(screen.queryByText('Ver como os outros veem')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Trocar fotos' })).toBeNull();
});

test('shows each section as a summary; the bio placeholder when empty', () => {
  const { unmount } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ProfilePage profile={helena} />
    </NextIntlClientProvider>,
  );
  expect(within(about()).getByText('Conte em poucas linhas como você lê.')).toBeTruthy();
  expect(within(location()).getByText('Belo Horizonte, Brasil', { selector: 'strong' })).toBeTruthy();
  expect(within(location()).getByText(/· lê em português e espanhol/)).toBeTruthy();
  expect(within(about()).queryByRole('textbox')).toBeNull();
  unmount();

  renderPage({ ...helena, bio: HELENA_BIO, city: null, countryCode: null, languages: [] });
  expect(within(about()).getByText(HELENA_BIO)).toBeTruthy();
  expect(within(location()).getByText('Diga de onde você é e em que línguas lê.')).toBeTruthy();
});

test('opening one section closes the others', async () => {
  const user = renderPage();
  await user.click(editIn(about()));
  expect(within(about()).getByText('Editando')).toBeTruthy();
  expect(within(about()).getByRole('textbox', { name: 'Nome de exibição' })).toBeTruthy();
  expect(within(about()).queryByRole('button', { name: 'Editar' })).toBeNull();

  await user.click(editIn(location()));
  expect(within(location()).getByText('Editando')).toBeTruthy();
  expect(within(location()).getByRole('combobox', { name: 'País' })).toBeTruthy();
  expect(within(about()).queryByRole('textbox')).toBeNull();
  expect(editIn(about())).toBeTruthy();
});

test('Cancelar closes the section without saving', async () => {
  const user = renderPage();
  await user.click(editIn(about()));
  await user.type(within(about()).getByRole('textbox', { name: 'Apresentação' }), 'Rascunho');
  await user.click(within(about()).getByRole('button', { name: 'Cancelar' }));
  expect(updateAboutAction).not.toHaveBeenCalled();
  expect(within(about()).getByText('Conte em poucas linhas como você lê.')).toBeTruthy();

  await user.click(editIn(about()));
  expect((within(about()).getByRole('textbox', { name: 'Apresentação' }) as HTMLTextAreaElement).value).toBe('');
});

test('editing then opening another section shows the pending notice; Descartar switches without saving', async () => {
  const user = renderPage();
  await user.click(editIn(about()));
  await user.type(within(about()).getByRole('textbox', { name: 'Apresentação' }), HELENA_BIO);
  await user.click(editIn(location()));

  expect(within(about()).getByText(pendingQuestion)).toBeTruthy();
  expect(within(about()).queryByRole('textbox')).toBeNull();
  expect(within(location()).queryByRole('combobox', { name: 'País' })).toBeNull();

  await user.click(within(about()).getByRole('button', { name: 'Descartar' }));
  expect(updateAboutAction).not.toHaveBeenCalled();
  expect(within(location()).getByRole('combobox', { name: 'País' })).toBeTruthy();
  expect(within(about()).getByText('Conte em poucas linhas como você lê.')).toBeTruthy();
});

test('opening another section without changes switches right away', async () => {
  const user = renderPage();
  await user.click(editIn(about()));
  await user.click(editIn(location()));
  expect(screen.queryByText(pendingQuestion)).toBeNull();
  expect(within(location()).getByRole('combobox', { name: 'País' })).toBeTruthy();
});

test('Salvar in the pending notice saves, toasts and then opens the requested section', async () => {
  updateAboutAction.mockResolvedValue({ ok: true, data: { ...helena, bio: HELENA_BIO } });
  const user = renderPage();
  await user.click(editIn(about()));
  await user.type(within(about()).getByRole('textbox', { name: 'Apresentação' }), HELENA_BIO);
  await user.click(editIn(location()));
  await user.click(within(about()).getByRole('button', { name: 'Salvar' }));

  expect(updateAboutAction).toHaveBeenCalledWith({ name: 'Helena Duarte', bio: HELENA_BIO });
  expect(toast.success).toHaveBeenCalledWith('“Sobre você” salvo.');
  expect(await within(location()).findByRole('combobox', { name: 'País' })).toBeTruthy();
  expect(within(about()).getByText(HELENA_BIO)).toBeTruthy();
});

test('a saved name replaces the one under the cover', async () => {
  updateAboutAction.mockResolvedValue({ ok: true, data: { ...helena, name: 'Helena Prado' } });
  const user = renderPage();
  await user.click(editIn(about()));
  const name = within(about()).getByRole('textbox', { name: 'Nome de exibição' });
  await user.clear(name);
  await user.type(name, 'Helena Prado');
  await user.click(within(about()).getByRole('button', { name: 'Salvar' }));

  expect(updateAboutAction).toHaveBeenCalledWith({ name: 'Helena Prado', bio: '' });
  expect(await screen.findByText('Helena Prado')).toBeTruthy();
  expect(screen.getByText('HP')).toBeTruthy();
  expect(within(about()).queryByRole('textbox')).toBeNull();
});

test('a BIO_TOO_LONG answer shows under the bio field, not only in a toast', async () => {
  updateAboutAction.mockResolvedValue({ ok: false, errors: ['BIO_TOO_LONG'] });
  const user = renderPage();
  await user.click(editIn(about()));
  const bio = within(about()).getByRole('textbox', { name: 'Apresentação' });
  await user.type(bio, HELENA_BIO);
  await user.click(within(about()).getByRole('button', { name: 'Salvar' }));

  expect(await within(about()).findByText('A apresentação passa de 300 caracteres.')).toBeTruthy();
  expect(bio.getAttribute('aria-invalid')).toBe('true');
  expect(toast.error).not.toHaveBeenCalled();
  expect(toast.success).not.toHaveBeenCalled();
});

test('a code no field owns goes to a toast and keeps the section open', async () => {
  updateAboutAction.mockResolvedValue({ ok: false, errors: ['INVALID_PROFILE_SECTION'] });
  const user = renderPage();
  await user.click(editIn(about()));
  await user.type(within(about()).getByRole('textbox', { name: 'Apresentação' }), HELENA_BIO);
  await user.click(within(about()).getByRole('button', { name: 'Salvar' }));

  expect(toast.error).toHaveBeenCalledWith('Não deu para salvar esta seção.');
  expect(within(about()).getByRole('textbox', { name: 'Apresentação' })).toBeTruthy();
});

test('a failed save from the pending notice brings the form back with the error', async () => {
  updateAboutAction.mockResolvedValue({ ok: false, errors: ['BIO_TOO_LONG'] });
  const user = renderPage();
  await user.click(editIn(about()));
  await user.type(within(about()).getByRole('textbox', { name: 'Apresentação' }), HELENA_BIO);
  await user.click(editIn(location()));
  await user.click(within(about()).getByRole('button', { name: 'Salvar' }));

  expect(await within(about()).findByText('A apresentação passa de 300 caracteres.')).toBeTruthy();
  expect(within(about()).queryByText(pendingQuestion)).toBeNull();
  expect(within(location()).queryByRole('combobox', { name: 'País' })).toBeNull();
});

test('the bio counter shows n / 300', async () => {
  const user = renderPage();
  await user.click(editIn(about()));
  expect(within(about()).getByText('0 / 300')).toBeTruthy();
  await user.type(within(about()).getByRole('textbox', { name: 'Apresentação' }), 'Leio');
  expect(within(about()).getByText('4 / 300')).toBeTruthy();
});

test('leaving the page discards the open section and its draft, so coming back finds the summaries', async () => {
  // Next keeps a page left behind mounted inside a hidden <Activity>.
  const page = (mode: 'visible' | 'hidden'): ReactNode => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <ProfilePage profile={helena} />
      </Activity>
    </NextIntlClientProvider>
  );
  const { rerender } = render(page('visible'));
  const user = userEvent.setup();
  await user.click(editIn(about()));
  await user.type(within(about()).getByRole('textbox', { name: 'Apresentação' }), HELENA_BIO);
  await user.click(editIn(location()));
  expect(within(about()).getByText(pendingQuestion)).toBeTruthy();

  rerender(page('hidden'));
  rerender(page('visible'));

  expect(within(about()).getByText('Conte em poucas linhas como você lê.')).toBeTruthy();
  expect(screen.queryByText(pendingQuestion)).toBeNull();
  expect(screen.queryByRole('textbox')).toBeNull();
  await user.click(editIn(about()));
  expect((within(about()).getByRole('textbox', { name: 'Apresentação' }) as HTMLTextAreaElement).value).toBe('');
  expect(updateAboutAction).not.toHaveBeenCalled();
});
