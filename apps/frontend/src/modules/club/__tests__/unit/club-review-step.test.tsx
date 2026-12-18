import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { ClubDraftSaveDTO, ClubViewDTO } from '@literaclubs/club';
import type { VideoProvider } from '@literaclubs/shared';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import type { ClubActionResult } from '../../data/club.actions';
import { ClubReviewStep } from '../../components/club-review-step.component';
import { completeDraftView } from '../mock/club-draft.mock';

const actions = vi.hoisted(() => ({
  publishDraftAction: vi.fn<(clubId: string) => Promise<ClubActionResult<{ slug: string }>>>(),
  saveDraftStepAction:
    vi.fn<(clubId: string, step: string, body: object) => Promise<ClubActionResult<ClubDraftSaveDTO>>>(),
}));
const router = vi.hoisted(() => ({
  push: vi.fn<(href: string) => void>(),
  replace: vi.fn<(href: string) => void>(),
  back: vi.fn<() => void>(),
  refresh: vi.fn<() => void>(),
}));

vi.mock('@/modules/club/data/club.actions', () => actions);
vi.mock('next/navigation', () => ({ useRouter: () => router }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  for (const action of Object.values(actions)) action.mockReset();
  for (const method of Object.values(router)) method.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

function renderReview(draft: ClubViewDTO = completeDraftView()) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubReviewStep draft={draft} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

test('shows the search card and the three sections, each with its Editar link back to the review', () => {
  renderReview();

  expect(screen.getByRole('heading', { level: 1, name: 'Tudo certo com Sertões e Veredas?' })).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Sertões e Veredas' })).toBeTruthy();
  expect(screen.getByText('Temático · Literatura brasileira')).toBeTruthy();
  expect(screen.getByText('Híbrido · Belo Horizonte')).toBeTruthy();
  expect(screen.getByText('Assim o clube aparece na busca.')).toBeTruthy();

  const sections = [
    ['Para quem', '/clubs/new?step=audience&from=review'],
    ['Encontros', '/clubs/new?step=meetings&from=review'],
    ['Quem entra', '/clubs/new?step=access&from=review'],
  ] as const;
  for (const [title, href] of sections) {
    expect(screen.getByRole('heading', { level: 2, name: new RegExp(`^${title}`) })).toBeTruthy();
    expect(screen.getByRole('link', { name: `Editar ${title}` }).getAttribute('href')).toBe(href);
  }
  expect(screen.getByText('Literatura brasileira, Romance')).toBeTruthy();
  expect(screen.getByText(/^Híbrido, mensal · Horário .*Brasília$/)).toBeTruthy();
  expect(screen.getByText('Público, com aprovação · até 40 pessoas · gratuito')).toBeTruthy();
  expect(screen.getByText('3 regras')).toBeTruthy();
});

test('a club without cover shows the default cover', () => {
  renderReview(completeDraftView({ coverUrl: null }));
  const card = screen.getByRole('article');
  expect(within(card).getByRole('img', { hidden: true }).getAttribute('src')).toBe('/images/club-cover-default.webp');
});

test('publishing a complete draft goes to the done screen', async () => {
  actions.publishDraftAction.mockResolvedValue({ ok: true, data: { slug: 'sertoes-e-veredas' } });
  const user = renderReview();

  await user.click(screen.getByRole('button', { name: 'Publicar clube' }));

  expect(actions.publishDraftAction).toHaveBeenCalledWith('club-1');
  await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/clubs/new?step=done&slug=sertoes-e-veredas'));
  // The navigation is still under way: the button stays busy rather than offer a second publish.
  await new Promise((resolve) => setTimeout(resolve, 0));
  const publishing = screen.getByRole('button', { name: 'Publicando…' }) as HTMLButtonElement;
  expect(publishing.disabled).toBe(true);
  expect((screen.getAllByRole('button', { name: 'Guardar rascunho' })[0] as HTMLButtonElement).disabled).toBe(true);
});

test('a failed publish frees the button again', async () => {
  actions.publishDraftAction.mockResolvedValue({ ok: false, errors: ['CLUB_NOT_DRAFT'], details: [] });
  const user = renderReview();

  await user.click(screen.getByRole('button', { name: 'Publicar clube' }));

  await screen.findByRole('alert');
  expect((screen.getByRole('button', { name: 'Publicar clube' }) as HTMLButtonElement).disabled).toBe(false);
});

test('an incomplete draft lists each missing field with a link to its step', async () => {
  actions.publishDraftAction.mockResolvedValue({
    ok: false,
    errors: ['CLUB_INCOMPLETE'],
    details: [{ fields: ['rules', 'slug'] }],
  });
  const user = renderReview();

  await user.click(screen.getByRole('button', { name: 'Publicar clube' }));

  const rules = await screen.findByRole('link', { name: 'Regras de participação' });
  expect(rules.getAttribute('href')).toBe('/clubs/new?step=access&from=review');
  expect(screen.getByRole('link', { name: 'Endereço do clube' }).getAttribute('href')).toBe(
    '/clubs/new?step=identity&from=review',
  );
  expect(router.replace).not.toHaveBeenCalled();
});

test('another publish error shows its message', async () => {
  actions.publishDraftAction.mockResolvedValue({ ok: false, errors: ['CLUB_NOT_DRAFT'], details: [] });
  const user = renderReview();

  await user.click(screen.getByRole('button', { name: 'Publicar clube' }));

  expect((await screen.findByRole('alert')).textContent).toContain('Este clube já foi publicado');
});

test('Guardar rascunho saves the review without advancing and goes home', async () => {
  const draft = completeDraftView();
  actions.saveDraftStepAction.mockResolvedValue({ ok: true, data: { draft, slugConflict: null } });
  const user = renderReview(draft);

  await user.click(screen.getByRole('button', { name: 'Guardar rascunho' }));

  expect(actions.saveDraftStepAction).toHaveBeenCalledWith('club-1', 'review', { advance: false });
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/'));
  expect(actions.publishDraftAction).not.toHaveBeenCalled();
});

test('shows an intro video review section with Editar link to identity only when draft.introVideo is set', () => {
  const { rerender } = render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubReviewStep draft={completeDraftView()} />
    </NextIntlClientProvider>,
  );
  expect(screen.queryByRole('heading', { level: 2, name: /^Apresentação/ })).toBeNull();

  rerender(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubReviewStep
        draft={completeDraftView({
          introVideoUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          introVideo: {
            url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            provider: 'youtube' as VideoProvider,
            videoId: 'dQw4w9WgXcQ',
            embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
            watchUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
          },
        })}
      />
    </NextIntlClientProvider>,
  );

  expect(screen.getByRole('heading', { level: 2, name: /^Apresentação/ })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Editar Apresentação' }).getAttribute('href')).toBe(
    '/clubs/new?step=identity&from=review',
  );
  expect(screen.getByRole('button', { name: /Reproduzir Sertões e Veredas \(YouTube\)/ })).toBeTruthy();
});
