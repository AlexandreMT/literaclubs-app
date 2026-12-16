import { Activity } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, expect, test, vi } from 'vitest';
import type { ClubReadingViewDTO } from '@literaclubs/club';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ClubReadingAddStage } from '../../components/club-reading-add-stage.component';
import { saveStageAction } from '../../data/club-reading.actions';
import { pagesOnlyReadingView, READING_VERSION } from '../mock/club-reading.mock';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('../../data/club-reading.actions', () => ({
  materialDownloadAction: vi.fn(),
  saveStageAction: vi.fn(),
  removeStageAction: vi.fn(),
  removeMaterialAction: vi.fn(),
}));

const save = vi.mocked(saveStageAction);

beforeEach(() => {
  save.mockReset();
  router.refresh.mockReset();
});

/** A weekly club whose only stage goes to page 148 and is discussed on 20 December at 19h30. */
function weeklyReading(): ClubReadingViewDTO {
  const reading = pagesOnlyReadingView();
  return {
    ...reading,
    meetingCadence: 'weekly',
    stages: reading.stages.map((stage) => ({
      ...stage,
      discussionAt: '2026-12-20T22:30:00.000Z',
      discussionLocal: { date: '2026-12-20', time: '19:30' },
    })),
  };
}

function renderAddStage(reading: ClubReadingViewDTO) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ol aria-label="Etapas">
        <ClubReadingAddStage reading={reading} />
      </ol>
    </NextIntlClientProvider>,
  );
}

test('the dashed button reads the suggested discussion from the club cadence', () => {
  renderAddStage(weeklyReading());

  const button = screen.getByRole('button', { name: /Adicionar etapa/ });
  expect(within(button).getByText('Sugestão: discussão em 27 de dezembro, uma semana depois')).toBeTruthy();
});

test('"Adicionar etapa" opens a new stage after the last one, on the next weekly discussion', async () => {
  renderAddStage(weeklyReading());

  await userEvent.click(screen.getByRole('button', { name: /Adicionar etapa/ }));

  expect(screen.getByRole('heading', { level: 2, name: 'Etapa 2' })).toBeTruthy();
  expect((screen.getByLabelText('Da página') as HTMLInputElement).value).toBe('149');
  expect((screen.getByLabelText('Até a página') as HTMLInputElement).value).toBe('288');
  expect((screen.getByLabelText('Data') as HTMLInputElement).value).toBe('2026-12-27');
  expect((screen.getByLabelText(/^Hora/) as HTMLInputElement).value).toBe('19:30');
  expect(screen.getByText('Sugerida pela periodicidade do clube (semanal).')).toBeTruthy();
});

test('the materials of a stage not yet saved are disabled, with the reason', async () => {
  renderAddStage(weeklyReading());

  await userEvent.click(screen.getByRole('button', { name: /Adicionar etapa/ }));

  expect(screen.getByText('Salve a etapa para adicionar materiais')).toBeTruthy();
  expect((screen.getByRole('button', { name: 'Enviar arquivo' }) as HTMLButtonElement).disabled).toBe(true);
  expect((screen.getByRole('button', { name: 'Adicionar link' }) as HTMLButtonElement).disabled).toBe(true);
});

test('saving the new stage posts it without a stage id and closes the editor', async () => {
  save.mockResolvedValue({ ok: true, data: { stageId: 'stage-2' } });
  renderAddStage(weeklyReading());

  await userEvent.click(screen.getByRole('button', { name: /Adicionar etapa/ }));
  await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));

  expect(save).toHaveBeenCalledWith(
    'classicos-de-domingo',
    'memorias-postumas',
    {
      stage: {
        pageFrom: 149,
        pageTo: 288,
        chapterFrom: null,
        chapterTo: null,
        discussionDate: '2026-12-27',
        discussionTime: '19:30',
      },
      expectedUpdatedAt: READING_VERSION,
    },
    undefined,
  );
  expect(await screen.findByRole('button', { name: /Adicionar etapa/ })).toBeTruthy();
  expect(router.refresh).toHaveBeenCalled();
});

test('without a cadence the button has no suggestion and the discussion starts empty', async () => {
  renderAddStage({ ...weeklyReading(), meetingCadence: 'no_fixed_date' });

  expect(screen.queryByText(/Sugestão/)).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: /Adicionar etapa/ }));
  expect((screen.getByLabelText('Data') as HTMLInputElement).value).toBe('');
  expect((screen.getByLabelText(/^Hora/) as HTMLInputElement).value).toBe('19:30');
});

test('leaving the page (hidden under <Activity>) discards the new stage', async () => {
  const view = (mode: 'visible' | 'hidden') => (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <Activity mode={mode}>
        <ol aria-label="Etapas">
          <ClubReadingAddStage reading={weeklyReading()} />
        </ol>
      </Activity>
    </NextIntlClientProvider>
  );
  const { rerender } = render(view('visible'));
  await userEvent.click(screen.getByRole('button', { name: /Adicionar etapa/ }));
  expect(screen.getByRole('heading', { level: 2, name: 'Etapa 2' })).toBeTruthy();

  rerender(view('hidden'));
  rerender(view('visible'));

  expect(screen.queryByRole('heading', { level: 2, name: 'Etapa 2' })).toBeNull();
  expect(screen.getByRole('button', { name: /Adicionar etapa/ })).toBeTruthy();
});
