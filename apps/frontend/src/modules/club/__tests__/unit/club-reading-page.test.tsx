import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { expect, test, vi } from 'vitest';
import type { ClubReadingViewDTO } from '@literaclubs/club';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { ClubReadingStageStatus, ClubReadingState } from '@literaclubs/club';
import { ClubReadingPage } from '../../components/club-reading-page.component';
import {
  concludedReadingView,
  managerReadingView,
  memberReadingView,
  nonMemberReadingView,
  pagesOnlyReadingView,
  videoMaterial,
} from '../mock/club-reading.mock';

vi.mock('../../data/club-reading.actions', () => ({ materialDownloadAction: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

function renderPage(
  reading: ClubReadingViewDTO,
  shelf: React.ReactNode = null,
  editing: { changeBook: React.ReactNode | null } | null = null,
) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubReadingPage reading={reading} shelf={shelf} editing={editing} />
    </NextIntlClientProvider>,
  );
}

function stageItem(position: number): HTMLElement {
  const stages = within(screen.getByRole('list', { name: 'Etapas' })).getAllByRole('listitem');
  const item = stages.find((each) => each.getAttribute('data-position') === String(position));
  if (!item) throw new Error(`stage ${position} not rendered`);
  return item;
}

test('a member sees the header, the current stage open with its materials and the next stages locked', () => {
  renderPage(memberReadingView(), <p>Na sua estante (card)</p>);

  expect(screen.getByRole('heading', { level: 1, name: 'Memórias Póstumas de Brás Cubas' })).toBeTruthy();
  expect(screen.getByText('Leitura do clube · em andamento')).toBeTruthy();
  expect(screen.getByText('Machado de Assis · 288 páginas')).toBeTruthy();
  expect(screen.getByText(/Etapa 2 de 4/)).toBeTruthy();
  expect(screen.getByText('22 de novembro a 17 de janeiro')).toBeTruthy();
  expect(screen.getByRole('link', { name: /Voltar ao clube/ }).getAttribute('href')).toBe(
    '/clubs/classicos-de-domingo',
  );

  const current = stageItem(2);
  expect(current.getAttribute('aria-current')).toBe('step');
  expect(within(current).getByRole('heading', { level: 2, name: 'Capítulos 41 a 80' })).toBeTruthy();
  expect(within(current).getByText('Agora')).toBeTruthy();
  expect(
    within(current).getByText('Páginas 73 a 148 · 7 a 20 de dezembro · discussão em 20 de dezembro, às 19h'),
  ).toBeTruthy();
  expect(within(current).getByRole('button', { name: /Linha do tempo do Segundo Reinado/ })).toBeTruthy();
  expect(within(current).getByText('PDF, 1,2 MB · Lúcia Ramos')).toBeTruthy();

  expect(within(stageItem(1)).getByText('Discutida')).toBeTruthy();
  expect(within(stageItem(1)).getByText('2 materiais')).toBeTruthy();
  expect(within(stageItem(3)).getByText('Comentários e materiais abrem em 21 de dezembro')).toBeTruthy();
  expect(within(stageItem(3)).getByText('A seguir')).toBeTruthy();
  expect(within(stageItem(4)).getByText('Comentários e materiais abrem em 4 de janeiro')).toBeTruthy();

  expect(screen.getByText('Próxima discussão')).toBeTruthy();
  expect(screen.getByText(/domingo, 20 de dezembro, às 19h/i, { selector: 'p.font-display' })).toBeTruthy();
  expect(screen.getByText('até a página 148')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Da leitura toda' })).toBeTruthy();
  expect(screen.getByRole('link', { name: /Machado e o defunto autor/ })).toBeTruthy();
  expect(screen.getByText('Na sua estante (card)')).toBeTruthy();
  expect(screen.queryByText('Os materiais ficam disponíveis para quem participa do clube')).toBeNull();
});

test('a discussed stage opens on demand with "Abrir a etapa"', async () => {
  renderPage(memberReadingView());
  const discussed = stageItem(1);
  expect(within(discussed).queryByText('Glossário do Rio imperial')).toBeNull();

  await userEvent.click(within(discussed).getByRole('button', { name: 'Abrir a etapa' }));

  expect(within(discussed).getByRole('button', { name: 'Fechar a etapa' }).getAttribute('aria-expanded')).toBe('true');
  expect(within(discussed).getByText('Glossário do Rio imperial')).toBeTruthy();
});

test('someone outside the club sees the schedule without materials and the members line', () => {
  renderPage(nonMemberReadingView(), <p>Na sua estante (card)</p>);

  expect(screen.getByText('Os materiais ficam disponíveis para quem participa do clube')).toBeTruthy();
  expect(screen.queryByText('Linha do tempo do Segundo Reinado')).toBeNull();
  expect(screen.queryByRole('heading', { name: 'Da leitura toda' })).toBeNull();
  expect(within(stageItem(1)).queryByRole('button', { name: 'Abrir a etapa' })).toBeNull();
  expect(within(stageItem(1)).queryByText(/materiais?$/)).toBeNull();
  // The route passes the shelf card for any signed-in person; the page shows what it gets.
  expect(screen.getByText('Na sua estante (card)')).toBeTruthy();
});

test('a concluded reading opens every stage, with no lock and no toggle', () => {
  renderPage(concludedReadingView());

  expect(screen.getByText(/Leitura do clube · concluída em janeiro/)).toBeTruthy();
  expect(screen.queryByText(/Comentários e materiais abrem em/)).toBeNull();
  expect(screen.queryByRole('button', { name: 'Abrir a etapa' })).toBeNull();
  expect(screen.getByText('Glossário do Rio imperial')).toBeTruthy();
  expect(screen.getByText('Mapa do Rio em 1840')).toBeTruthy();
  expect(screen.queryByText('Agora')).toBeNull();
  expect(screen.queryByText('Próxima discussão')).toBeNull();
});

test('a stage with only pages takes the pages as its title', () => {
  renderPage(pagesOnlyReadingView());

  const only = stageItem(1);
  expect(within(only).getByRole('heading', { level: 2, name: 'Páginas 1 a 148' })).toBeTruthy();
  expect(within(only).getByText(/^22 de novembro a 20 de dezembro · discussão em/)).toBeTruthy();
});

test('a manager sees the materials of a stage not yet started, marked with the day they open', () => {
  renderPage(managerReadingView());

  const upcoming = stageItem(3);
  expect(within(upcoming).getByText('Mapa do Rio em 1840')).toBeTruthy();
  expect(within(upcoming).getByText('Visível a partir de 21 de dezembro')).toBeTruthy();
  expect(within(upcoming).getByText('Comentários e materiais abrem em 21 de dezembro')).toBeTruthy();
});

test('a discussed stage without materials offers no toggle', () => {
  const reading = memberReadingView();
  renderPage({
    ...reading,
    stages: reading.stages.map((each) => (each.position === 1 ? { ...each, materialCount: 0, materials: [] } : each)),
  });
  expect(within(stageItem(1)).queryByRole('button', { name: 'Abrir a etapa' })).toBeNull();
  expect(within(stageItem(1)).getByText('Discutida')).toBeTruthy();
});

test('a scheduled reading points "Próxima discussão" at stage 1', () => {
  const reading = memberReadingView();
  renderPage({
    ...reading,
    state: ClubReadingState.Scheduled,
    currentStagePosition: null,
    nextDiscussionAt: reading.stages[0]!.discussionAt,
    stages: reading.stages.map((each) => ({ ...each, status: ClubReadingStageStatus.Upcoming, materials: [] })),
  });
  expect(screen.getByText('Próxima discussão')).toBeTruthy();
  expect(screen.getByText('até a página 72')).toBeTruthy();
});

test('a manager edits in place: the notice, "Editar" on each stage, the actions and "Adicionar etapa"', () => {
  renderPage(managerReadingView(), null, { changeBook: <button type="button">Trocar livro</button> });

  expect(screen.getByText(ptBR.club.reading.edit.notice)).toBeTruthy();
  for (const position of [1, 2, 3, 4]) {
    expect(screen.getByRole('button', { name: `Editar a etapa ${position}` })).toBeTruthy();
  }
  expect(screen.getByRole('button', { name: 'Trocar livro' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Concluir leitura' })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Adicionar etapa/ })).toBeTruthy();
});

test('without the editing slots, or once concluded, a manager reads only', () => {
  renderPage(managerReadingView());
  expect(screen.queryByRole('button', { name: /Editar a etapa/ })).toBeNull();

  renderPage({ ...concludedReadingView(), canManage: true }, null, { changeBook: null });
  expect(screen.queryByRole('button', { name: /Editar a etapa/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Concluir leitura' })).toBeNull();
  expect(screen.queryByRole('button', { name: /Adicionar etapa/ })).toBeNull();
});

test('a video material renders its role badge, expands an active iframe on click, and unmounts it on collapse', async () => {
  const reading = memberReadingView({ wholeReadingMaterials: [videoMaterial()] });
  renderPage(reading);

  expect(document.querySelector('iframe')).toBeNull();
  const toggle = screen.getByRole('button', { name: /Live de discussão/ });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(screen.getByText('Transmissão ao vivo')).toBeTruthy();

  await userEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  const iframe = document.querySelector('iframe');
  expect(iframe).not.toBeNull();
  expect(iframe?.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');

  await userEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(document.querySelector('iframe')).toBeNull();
});
