import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import type { ClubActionResult } from '../../data/club.actions';
import { ClubDraftResume } from '../../components/club-draft-resume.component';
import { draftView } from '../mock/club-draft.mock';

const { discardDraftAction, router } = vi.hoisted(() => ({
  discardDraftAction: vi.fn<(clubId: string) => Promise<ClubActionResult<null>>>(),
  router: { push: vi.fn<(href: string) => void>(), refresh: vi.fn<() => void>() },
}));

vi.mock('@/modules/club/data/club.actions', () => ({ discardDraftAction }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  discardDraftAction.mockReset();
  router.push.mockReset();
  router.refresh.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

function renderResume() {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubDraftResume draft={draftView({ furthestStep: 'meetings' })} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

test('names the draft, the step it stopped at and offers both ways on', () => {
  renderResume();

  expect(screen.getByText('Sertões e Veredas')).toBeTruthy();
  expect(screen.getByText('Parou no passo 3, Encontros. Editado em 4 de dezembro.')).toBeTruthy();
  const resume = screen.getByRole('link', { name: 'Continuar de onde parei' });
  expect(resume.getAttribute('href')).toBe('/clubs/new?step=meetings');
  expect(screen.getByRole('button', { name: 'Descartar e começar outro' })).toBeTruthy();
});

test('"Descartar e começar outro" discards the draft and opens an empty step 1', async () => {
  discardDraftAction.mockResolvedValue({ ok: true, data: null });
  const user = renderResume();

  await user.click(screen.getByRole('button', { name: 'Descartar e começar outro' }));

  expect(discardDraftAction).toHaveBeenCalledWith('club-1');
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/clubs/new?step=identity'));
});

test('a failed discard stays and says why', async () => {
  discardDraftAction.mockResolvedValue({ ok: false, errors: ['CLUB_NOT_FOUND'], details: [] });
  const user = renderResume();

  await user.click(screen.getByRole('button', { name: 'Descartar e começar outro' }));

  expect(await screen.findByText('Não encontramos este clube.')).toBeTruthy();
  expect(router.push).not.toHaveBeenCalled();
});
