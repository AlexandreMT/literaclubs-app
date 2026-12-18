import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { ClubReadingStageViewDTO } from '@literaclubs/club';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ClubReadingStageSection } from '../../components/club-reading-stage-section.component';
import { materialDownloadAction } from '../../data/club-reading.actions';
import { fileMaterial, linkMaterial, memberReadingView, READING_VERSION } from '../mock/club-reading.mock';

vi.mock('../../data/club-reading.actions', () => ({ materialDownloadAction: vi.fn() }));

const download = vi.mocked(materialDownloadAction);
const assign = vi.fn();
const originalLocation = window.location;

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  download.mockReset();
  assign.mockReset();
  Object.defineProperty(window, 'location', { configurable: true, value: { ...originalLocation, assign } });
});

afterEach(() => {
  document.documentElement.lang = '';
  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
});

function currentStage(overrides: Partial<ClubReadingStageViewDTO> = {}): ClubReadingStageViewDTO {
  const stage = memberReadingView().stages[1]!;
  return { ...stage, ...overrides };
}

function renderStage(stage: ClubReadingStageViewDTO) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ol aria-label="Etapas">
        <ClubReadingStageSection
          clubSlug="classicos-de-domingo"
          readingSlug="memorias-postumas"
          readingUpdatedAt={READING_VERSION}
          stage={stage}
          concluded={false}
        />
      </ol>
    </NextIntlClientProvider>,
  );
}

test('a file material asks for its address and opens it', async () => {
  download.mockResolvedValue({ ok: true, data: { url: 'https://files.example.com/signed' } });
  renderStage(currentStage());

  await userEvent.click(screen.getByRole('button', { name: /Linha do tempo do Segundo Reinado/ }));

  expect(download).toHaveBeenCalledWith('classicos-de-domingo', 'memorias-postumas', 'material-timeline');
  expect(assign).toHaveBeenCalledWith('https://files.example.com/signed');
});

test('a refused download shows the translated code with its date', async () => {
  download.mockResolvedValue({
    ok: false,
    errors: ['CLUB_READING_MATERIAL_NOT_YET_AVAILABLE'],
    details: [{ availableOn: '2026-12-21' }],
  });
  renderStage(currentStage());

  await userEvent.click(screen.getByRole('button', { name: /Linha do tempo do Segundo Reinado/ }));

  expect((await screen.findByRole('alert')).textContent).toBe(
    'Este material abre para o clube em 21 de dezembro, quando a etapa começa.',
  );
  expect(assign).not.toHaveBeenCalled();
});

test('a link opens in a new tab, its description first in the line', () => {
  renderStage(currentStage({ materials: [linkMaterial()], materialCount: 1 }));

  const link = screen.getByRole('link', { name: /Machado e o defunto autor/ });
  expect(link.getAttribute('href')).toBe('https://example.com/podcast');
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('rel')).toBe('noopener noreferrer');
  expect(screen.getByText('Podcast, 32 min · sem spoiler · Lúcia Ramos')).toBeTruthy();
});

test('a file with a description shows it before the type and size', () => {
  renderStage(currentStage({ materials: [fileMaterial({ description: 'Resumo em 3 páginas' })], materialCount: 1 }));
  expect(screen.getByText('Resumo em 3 páginas · PDF, 1,2 MB · Lúcia Ramos')).toBeTruthy();
});

test('the current stage without materials says so', () => {
  renderStage(currentStage({ materials: [], materialCount: 0 }));
  expect(screen.getByText('Nenhum material nesta etapa.')).toBeTruthy();
});
