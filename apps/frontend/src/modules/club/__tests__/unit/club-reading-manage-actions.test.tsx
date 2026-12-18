import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ClubReadingState, type ClubReadingViewDTO } from '@literaclubs/club';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ClubReadingManageActions } from '../../components/club-reading-manage-actions.component';
import { concludeReadingAction, removeMaterialAction, removeReadingAction } from '../../data/club-reading.actions';
import { managerReadingView } from '../mock/club-reading.mock';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../data/club-reading.actions', () => ({
  concludeReadingAction: vi.fn(),
  removeReadingAction: vi.fn(),
  removeMaterialAction: vi.fn(),
  materialDownloadAction: vi.fn(),
}));

const conclude = vi.mocked(concludeReadingAction);
const removeReading = vi.mocked(removeReadingAction);

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  conclude.mockReset();
  removeReading.mockReset();
  router.refresh.mockReset();
  router.push.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

function renderActions(reading: ClubReadingViewDTO, changeBook: React.ReactNode = null) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubReadingManageActions reading={reading} changeBook={changeBook} />
    </NextIntlClientProvider>,
  );
}

test('"Concluir leitura" calls the action only after the confirmation', async () => {
  conclude.mockResolvedValue({ ok: true, data: null });
  renderActions(managerReadingView());

  await userEvent.click(screen.getByRole('button', { name: 'Concluir leitura' }));
  expect(conclude).not.toHaveBeenCalled();

  const dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getByText('Concluir a leitura?')).toBeTruthy();
  await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir leitura' }));

  expect(conclude).toHaveBeenCalledWith('classicos-de-domingo', 'memorias-postumas');
  expect(router.refresh).toHaveBeenCalled();
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

test('a reading not started yet offers no "Concluir leitura"', () => {
  renderActions({ ...managerReadingView(), state: ClubReadingState.Scheduled });

  expect(screen.queryByRole('button', { name: 'Concluir leitura' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Materiais da leitura toda' })).toBeTruthy();
});

test('closing the confirmation concludes nothing', async () => {
  renderActions(managerReadingView());

  await userEvent.click(screen.getByRole('button', { name: 'Concluir leitura' }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }));

  expect(conclude).not.toHaveBeenCalled();
});

test('a refused conclusion keeps the dialog open with the translated code', async () => {
  conclude.mockResolvedValue({ ok: false, errors: ['CLUB_READING_FORBIDDEN'], details: [] });
  renderActions(managerReadingView());

  await userEvent.click(screen.getByRole('button', { name: 'Concluir leitura' }));
  const dialog = await screen.findByRole('alertdialog');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Concluir leitura' }));

  expect(await within(dialog).findByText(ptBR.errors.CLUB_READING_FORBIDDEN)).toBeTruthy();
  expect(router.refresh).not.toHaveBeenCalled();
});

test('the reminder appears once the final discussion has passed', () => {
  renderActions({
    ...managerReadingView(),
    state: ClubReadingState.AwaitingConclusion,
    currentStagePosition: null,
    nextDiscussionAt: null,
  });

  expect(screen.getByText('A discussão final foi em 17 de janeiro. Concluir leitura?')).toBeTruthy();
});

test('no reminder while the reading is in progress', () => {
  renderActions(managerReadingView());

  expect(screen.queryByText(/A discussão final foi/)).toBeNull();
});

test('"Remover leitura" is hidden when the reading cannot be removed', () => {
  renderActions({ ...managerReadingView(), canRemove: false });

  expect(screen.queryByRole('button', { name: 'Remover leitura' })).toBeNull();
});

test('"Remover leitura" asks first, then goes back to the club page', async () => {
  removeReading.mockResolvedValue({ ok: true, data: null });
  renderActions({ ...managerReadingView(), canRemove: true });

  await userEvent.click(screen.getByRole('button', { name: 'Remover leitura' }));
  expect(removeReading).not.toHaveBeenCalled();
  const dialog = await screen.findByRole('alertdialog');
  await userEvent.click(within(dialog).getByRole('button', { name: 'Remover leitura' }));

  expect(removeReading).toHaveBeenCalledWith('classicos-de-domingo', 'memorias-postumas');
  expect(router.push).toHaveBeenCalledWith('/clubs/classicos-de-domingo');
});

test('the change-book slot shows when the app layer gives one', () => {
  renderActions(managerReadingView(), <button type="button">Trocar livro</button>);

  expect(screen.getByRole('button', { name: 'Trocar livro' })).toBeTruthy();
});

test('"Materiais da leitura toda" opens the whole-reading materials, editable on their own', async () => {
  const removeMaterial = vi.mocked(removeMaterialAction);
  removeMaterial.mockResolvedValue({ ok: true, data: null });
  renderActions(managerReadingView());

  await userEvent.click(screen.getByRole('button', { name: 'Materiais da leitura toda' }));

  const dialog = await screen.findByRole('dialog', { name: 'Materiais da leitura toda' });
  expect(within(dialog).getByRole('region', { name: 'Materiais da leitura toda' })).toBeTruthy();
  expect(within(dialog).getByRole('button', { name: 'Enviar arquivo' })).toBeTruthy();
  expect(within(dialog).queryByText('Salve a etapa para adicionar materiais')).toBeNull();
  await userEvent.click(within(dialog).getByRole('button', { name: 'Remover Machado e o defunto autor' }));

  expect(removeMaterial).toHaveBeenCalledWith('classicos-de-domingo', 'memorias-postumas', 'material-podcast');
  expect(router.refresh).toHaveBeenCalled();
});
