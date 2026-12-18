import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import { startReadingAction } from '@/modules/club/data/club-reading.actions';
import { clubReadingRoute } from '@/shared/routes.constant';
import ptBR from '../../../../../../../../../messages/pt-BR.json';
import type { ClubBookSearchProps } from '../../club-book-search.component';
import { StartReadingForm } from '../../start-reading-form.component';

const router = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn(), replace: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/modules/club/data/club-reading.actions', () => ({
  startReadingAction: vi.fn(),
  saveStageAction: vi.fn(),
  removeStageAction: vi.fn(),
  removeMaterialAction: vi.fn(),
  materialDownloadAction: vi.fn(),
}));
// The search has its own tests: here it only hands over a 368-page book.
vi.mock('../../club-book-search.component', () => ({
  ClubBookSearch: ({ onPick }: ClubBookSearchProps) => (
    <button
      type="button"
      onClick={() =>
        void onPick({
          workId: 'work-bras-cubas',
          editionId: 'edition-1881',
          title: 'Memórias Póstumas de Brás Cubas',
          authors: ['Machado de Assis'],
          coverUrl: null,
          pageCount: 368,
        })
      }
    >
      pick
    </button>
  ),
}));

const start = vi.mocked(startReadingAction);

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  start.mockReset();
  router.push.mockReset();
  // 02:00 UTC on the 16th is still the 15th in São Paulo: the start is the club's day, not the machine's.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-16T02:00:00.000Z'));
});

afterEach(() => {
  document.documentElement.lang = '';
  vi.useRealTimers();
});

function renderForm() {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <StartReadingForm clubSlug="classicos-de-domingo" timeZone="America/Sao_Paulo" meetingCadence="weekly" />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const value = (label: string | RegExp) => (screen.getByLabelText(label) as HTMLInputElement).value;

test('picking a book opens stage 1 with the whole book, today in the club zone and the weekly discussion', async () => {
  const user = renderForm();
  expect(screen.queryByLabelText('Da página')).toBeNull();

  await user.click(screen.getByRole('button', { name: 'pick' }));

  expect(screen.getByRole('heading', { level: 2, name: 'Etapa 1' })).toBeTruthy();
  expect(value('Da página')).toBe('1');
  expect(value('Até a página')).toBe('368');
  expect(value('Início da leitura')).toBe('2026-12-15');
  expect(value('Data')).toBe('2026-12-22');
  expect(value(/^Hora/)).toBe('19:00');
  expect(screen.getByText('Sugerida pela periodicidade do clube (semanal).')).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Memórias Póstumas de Brás Cubas' })).toBeTruthy();
  expect(start).not.toHaveBeenCalled();
});

test('"Salvar e publicar" starts the reading and opens its page', async () => {
  start.mockResolvedValue({ ok: true, data: { slug: 'memorias-postumas' } });
  const user = renderForm();
  await user.click(screen.getByRole('button', { name: 'pick' }));

  await user.click(screen.getByRole('button', { name: 'Salvar e publicar' }));

  expect(start).toHaveBeenCalledWith('classicos-de-domingo', {
    workId: 'work-bras-cubas',
    editionId: 'edition-1881',
    startsOn: '2026-12-15',
    firstStage: {
      pageFrom: 1,
      pageTo: 368,
      chapterFrom: null,
      chapterTo: null,
      discussionDate: '2026-12-22',
      discussionTime: '19:00',
    },
  });
  expect(router.push).toHaveBeenCalledWith(clubReadingRoute('classicos-de-domingo', 'memorias-postumas'));
});

test('after publishing, the button stays pending and a second click starts nothing', async () => {
  start.mockResolvedValue({ ok: true, data: { slug: 'memorias-postumas' } });
  const user = renderForm();
  await user.click(screen.getByRole('button', { name: 'pick' }));

  await user.click(screen.getByRole('button', { name: 'Salvar e publicar' }));
  const pending = screen.getByRole('button', { name: 'Publicando…' }) as HTMLButtonElement;
  expect(pending.disabled).toBe(true);
  await user.click(pending);
  fireEvent.submit(pending.form!);

  expect(start).toHaveBeenCalledTimes(1);
});

test('a failed publish enables the button again', async () => {
  start.mockResolvedValue({ ok: false, errors: ['DEFAULT_API_ERROR'], details: [] });
  const user = renderForm();
  await user.click(screen.getByRole('button', { name: 'pick' }));

  await user.click(screen.getByRole('button', { name: 'Salvar e publicar' }));

  expect((screen.getByRole('button', { name: 'Salvar e publicar' }) as HTMLButtonElement).disabled).toBe(false);
});

test('a discussion out of order shows the API message under the discussion', async () => {
  start.mockResolvedValue({
    ok: false,
    errors: ['CLUB_READING_DISCUSSION_OUT_OF_ORDER'],
    details: [{ stage: 1, neighborStage: null, mustBe: 'onOrAfter', neighborDate: '2026-12-15' }],
  });
  const user = renderForm();
  await user.click(screen.getByRole('button', { name: 'pick' }));

  await user.click(screen.getByRole('button', { name: 'Salvar e publicar' }));

  const message = await screen.findByText('A discussão da etapa 1 precisa ser no dia 15 de dezembro ou depois.');
  expect(screen.getByLabelText('Data').getAttribute('aria-describedby')).toBe(message.id);
  expect(router.push).not.toHaveBeenCalled();
});

test('"Cancelar" drops the book and returns to the search', async () => {
  const user = renderForm();
  await user.click(screen.getByRole('button', { name: 'pick' }));

  await user.click(screen.getByRole('button', { name: 'Cancelar' }));

  expect(screen.queryByLabelText('Da página')).toBeNull();
  expect(screen.getByRole('button', { name: 'pick' })).toBeTruthy();
});
