import { Activity } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { ClubReadingStageViewDTO } from '@literaclubs/club';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ClubReadingStageSection } from '../../components/club-reading-stage-section.component';
import type { ClubReadingStageManage } from '../../components/club-reading-stage-editor.component';
import { removeStageAction, saveStageAction } from '../../data/club-reading.actions';
import { managerReadingView, READING_VERSION } from '../mock/club-reading.mock';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../data/club-reading.actions', () => ({
  materialDownloadAction: vi.fn(),
  saveStageAction: vi.fn(),
  removeStageAction: vi.fn(),
  removeMaterialAction: vi.fn(),
}));

const save = vi.mocked(saveStageAction);
const removeStage = vi.mocked(removeStageAction);

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  save.mockReset();
  removeStage.mockReset();
  router.refresh.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

const MANAGE: ClubReadingStageManage = {
  totalPages: 288,
  timeZone: 'America/Sao_Paulo',
  readingStartsOn: '2026-11-22',
  removable: true,
};

function stageAt(position: number): ClubReadingStageViewDTO {
  return managerReadingView().stages[position - 1]!;
}

function renderStage(stage: ClubReadingStageViewDTO, manage: ClubReadingStageManage = MANAGE) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ol aria-label="Etapas">
        <ClubReadingStageSection
          clubSlug="classicos-de-domingo"
          readingSlug="memorias-postumas"
          readingUpdatedAt={READING_VERSION}
          stage={stage}
          concluded={false}
          manage={manage}
        />
      </ol>
    </NextIntlClientProvider>,
  );
}

async function openEditor(position: number) {
  await userEvent.click(screen.getByRole('button', { name: `Editar a etapa ${position}` }));
}

test('"Editar" opens the stage in place, prefilled from its discussion in the club zone', async () => {
  renderStage(stageAt(3));
  await openEditor(3);

  expect(screen.getByRole('heading', { level: 2, name: 'Etapa 3' })).toBeTruthy();
  expect(screen.getByText('Editando')).toBeTruthy();
  expect((screen.getByLabelText('Da página') as HTMLInputElement).value).toBe('149');
  expect((screen.getByLabelText('Até a página') as HTMLInputElement).value).toBe('220');
  expect((screen.getByLabelText('Do capítulo') as HTMLInputElement).value).toBe('81');
  expect((screen.getByLabelText('Até o capítulo') as HTMLInputElement).value).toBe('120');
  expect((screen.getByLabelText('Data') as HTMLInputElement).value).toBe('2027-01-03');
  expect((screen.getByLabelText(/^Hora/) as HTMLInputElement).value).toBe('19:00');
  expect(screen.getByText('A etapa vai do dia seguinte à discussão anterior (21 de dezembro) até esta.')).toBeTruthy();
  expect(screen.queryByLabelText('Início da leitura')).toBeNull();
});

test('saving pages out of order shows the schema message and calls no action', async () => {
  renderStage(stageAt(3));
  await openEditor(3);

  const from = screen.getByLabelText('Da página');
  await userEvent.clear(from);
  await userEvent.type(from, '230');
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  const pages = screen.getByRole('group', { name: 'Trecho' });
  expect(await within(pages).findByText(ptBR.errors.CLUB_READING_PAGES_INVALID)).toBeTruthy();
  expect(save).not.toHaveBeenCalled();
});

test('an overlap answered by the API shows under the pages, with its details', async () => {
  save.mockResolvedValue({
    ok: false,
    errors: ['CLUB_READING_STAGE_OVERLAP'],
    details: [{ stage: 3, previousStage: 2, previousPageTo: 148 }],
  });
  renderStage(stageAt(3));
  await openEditor(3);

  const from = screen.getByLabelText('Da página');
  await userEvent.clear(from);
  await userEvent.type(from, '140');
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  const pages = screen.getByRole('group', { name: 'Trecho' });
  expect(await within(pages).findByText('A etapa 2 vai até a página 148. Comece a etapa 3 na 149.')).toBeTruthy();
  expect(from.getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByLabelText('Até a página').getAttribute('aria-invalid')).toBe('true');
  expect(save).toHaveBeenCalledWith(
    'classicos-de-domingo',
    'memorias-postumas',
    {
      stage: {
        pageFrom: 140,
        pageTo: 220,
        chapterFrom: 81,
        chapterTo: 120,
        discussionDate: '2027-01-03',
        discussionTime: '19:00',
      },
      expectedUpdatedAt: READING_VERSION,
    },
    'stage-3',
  );
});

test('a saved stage closes the editor and refreshes the page', async () => {
  save.mockResolvedValue({ ok: true, data: { stageId: 'stage-3' } });
  renderStage(stageAt(3));
  await openEditor(3);

  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  expect(await screen.findByRole('button', { name: 'Editar a etapa 3' })).toBeTruthy();
  expect(router.refresh).toHaveBeenCalled();
});

test('a conflict shows the message at the form, with "Recarregar"', async () => {
  save.mockResolvedValue({ ok: false, errors: ['CLUB_READING_CONFLICT'], details: [] });
  renderStage(stageAt(3));
  await openEditor(3);

  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  const alert = await screen.findByText(ptBR.errors.CLUB_READING_CONFLICT);
  expect(
    within(screen.getByRole('group', { name: 'Trecho' })).queryByText(ptBR.errors.CLUB_READING_CONFLICT),
  ).toBeNull();
  expect(alert).toBeTruthy();
  await userEvent.click(screen.getByRole('button', { name: 'Recarregar' }));
  expect(router.refresh).toHaveBeenCalled();
});

test('"Cancelar" closes the editor and the next opening shows the original values', async () => {
  renderStage(stageAt(3));
  await openEditor(3);

  const to = screen.getByLabelText('Até a página');
  await userEvent.clear(to);
  await userEvent.type(to, '200');
  await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));

  expect(screen.queryByLabelText('Até a página')).toBeNull();
  await openEditor(3);
  expect((screen.getByLabelText('Até a página') as HTMLInputElement).value).toBe('220');
  expect(save).not.toHaveBeenCalled();
});

test('stage 1 edits the reading start too, and sends it', async () => {
  save.mockResolvedValue({ ok: true, data: { stageId: 'stage-1' } });
  renderStage(stageAt(1));
  await openEditor(1);

  const startsOn = screen.getByLabelText('Início da leitura') as HTMLInputElement;
  expect(startsOn.value).toBe('2026-11-22');
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  expect(save).toHaveBeenCalledWith(
    'classicos-de-domingo',
    'memorias-postumas',
    expect.objectContaining({ startsOn: '2026-11-22', expectedUpdatedAt: READING_VERSION }),
    'stage-1',
  );
});

test('the club zone shows next to the time when it is not the display zone', async () => {
  renderStage(stageAt(3), { ...MANAGE, timeZone: 'Europe/Lisbon' });
  await openEditor(3);

  expect(screen.getByLabelText(/^Hora/).closest('label')?.textContent).toMatch(/Lisbon/);
});

test('"Remover etapa" asks first, then removes and refreshes', async () => {
  removeStage.mockResolvedValue({ ok: true, data: null });
  renderStage(stageAt(3));
  await openEditor(3);

  await userEvent.click(screen.getByRole('button', { name: 'Remover etapa' }));
  expect(removeStage).not.toHaveBeenCalled();
  const dialog = await screen.findByRole('alertdialog');
  expect(within(dialog).getByText('Remover a etapa 3?')).toBeTruthy();
  await userEvent.click(within(dialog).getByRole('button', { name: 'Remover etapa' }));

  expect(removeStage).toHaveBeenCalledWith('classicos-de-domingo', 'memorias-postumas', 'stage-3', READING_VERSION);
  expect(router.refresh).toHaveBeenCalled();
});

test('"Remover etapa" is absent when the reading has one stage', async () => {
  renderStage(stageAt(3), { ...MANAGE, removable: false });
  await openEditor(3);

  expect(screen.queryByRole('button', { name: 'Remover etapa' })).toBeNull();
});

test('an API error on the discussion marks both the day and the time', async () => {
  save.mockResolvedValue({
    ok: false,
    errors: ['CLUB_READING_DISCUSSION_OUT_OF_ORDER'],
    details: [{ stage: 3, mustBe: 'after', neighborDate: '2026-12-20' }],
  });
  renderStage(stageAt(3));
  await openEditor(3);

  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  const discussion = screen.getByRole('group', { name: 'Discussão' });
  expect(
    await within(discussion).findByText('A discussão da etapa 3 precisa ser depois de 20 de dezembro.'),
  ).toBeTruthy();
  expect(screen.getByLabelText('Data').getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByLabelText(/^Hora/).getAttribute('aria-invalid')).toBe('true');
  expect(screen.getByLabelText('Da página').getAttribute('aria-invalid')).toBe('false');
});

test('leaving the page (hidden under <Activity>) discards the open draft', async () => {
  const view = (mode: 'visible' | 'hidden') => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <ol aria-label="Etapas">
          <ClubReadingStageSection
            clubSlug="classicos-de-domingo"
            readingSlug="memorias-postumas"
            readingUpdatedAt={READING_VERSION}
            stage={stageAt(3)}
            concluded={false}
            manage={MANAGE}
          />
        </ol>
      </Activity>
    </NextIntlClientProvider>
  );
  const { rerender } = render(view('visible'));
  await openEditor(3);
  const to = screen.getByLabelText('Até a página');
  await userEvent.clear(to);
  await userEvent.type(to, '200');

  rerender(view('hidden'));
  rerender(view('visible'));

  expect(screen.queryByLabelText('Até a página')).toBeNull();
  await openEditor(3);
  expect((screen.getByLabelText('Até a página') as HTMLInputElement).value).toBe('220');
});
