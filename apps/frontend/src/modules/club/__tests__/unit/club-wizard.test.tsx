import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { ClubDraftSaveDTO, ClubViewDTO } from '@literaclubs/club';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import type { ClubActionResult } from '../../data/club.actions';
import { ClubWizard, type ClubWizardProps } from '../../components/club-wizard.component';
import { draftView } from '../mock/club-draft.mock';

const actions = vi.hoisted(() => ({
  startDraftAction: vi.fn<(name: string) => Promise<ClubActionResult<ClubDraftSaveDTO>>>(),
  saveDraftStepAction:
    vi.fn<(clubId: string, step: string, body: object) => Promise<ClubActionResult<ClubDraftSaveDTO>>>(),
  currentDraftAction: vi.fn<() => Promise<ClubActionResult<ClubViewDTO | null>>>(),
  checkSlugAction: vi.fn(),
  searchGenresAction: vi.fn(),
  removeCoverAction: vi.fn(),
  discardDraftAction: vi.fn(),
  publishDraftAction: vi.fn(),
}));
const router = vi.hoisted(() => ({
  push: vi.fn<(href: string) => void>(),
  replace: vi.fn<(href: string) => void>(),
  back: vi.fn<() => void>(),
  refresh: vi.fn<() => void>(),
}));

vi.mock('@/modules/club/data/club.actions', () => actions);
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const DEFAULTS = { timeZone: 'America/Sao_Paulo', timeZoneDetected: true, primaryLanguage: 'pt', countryCode: 'BR' };

beforeEach(() => {
  for (const action of Object.values(actions)) action.mockReset();
  for (const method of Object.values(router)) method.mockReset();
  actions.checkSlugAction.mockResolvedValue({ ok: true, data: { slug: 'x', available: true, suggestion: null } });
  actions.searchGenresAction.mockResolvedValue({ ok: true, data: [] });
});

function renderWizard(props: Partial<ClubWizardProps> = {}) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <ClubWizard draft={null} step="identity" fromReview={false} defaults={DEFAULTS} {...props} />
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

const saved = (draft: ClubViewDTO, slugConflict: ClubDraftSaveDTO['slugConflict'] = null) =>
  ({ ok: true, data: { draft, slugConflict } }) as const;

const nameInput = () => screen.getByRole('textbox', { name: 'Nome do clube' });
const continueButton = () => screen.getByRole('button', { name: 'Continuar' });

describe('step 1 of a new club', () => {
  test('an empty name shows the required message, focuses the name and calls no action', async () => {
    const user = renderWizard();

    await user.click(continueButton());

    expect(await screen.findByText('Dê um nome ao clube para continuar.')).toBeTruthy();
    expect(document.activeElement).toBe(nameInput());
    expect(actions.startDraftAction).not.toHaveBeenCalled();
    expect(actions.saveDraftStepAction).not.toHaveBeenCalled();
  });

  test('with a name it starts the draft, saves the step and goes to the audience step', async () => {
    const draft = draftView();
    actions.startDraftAction.mockResolvedValue(saved(draft));
    actions.saveDraftStepAction.mockResolvedValue(saved({ ...draft, furthestStep: 'audience' }));
    const user = renderWizard();

    await user.type(nameInput(), 'Sertões e Veredas');
    await user.click(continueButton());

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/clubs/new?step=audience'));
    expect(actions.startDraftAction).toHaveBeenCalledWith('Sertões e Veredas');
    expect(actions.saveDraftStepAction).toHaveBeenCalledWith('club-1', 'identity', {
      name: 'Sertões e Veredas',
      description: null,
      introVideoUrl: null,
    });
  });

  test('typing a valid introVideoUrl shows a facade preview and sends it on save', async () => {
    const draft = draftView();
    actions.startDraftAction.mockResolvedValue(saved(draft));
    actions.saveDraftStepAction.mockResolvedValue(saved({ ...draft, furthestStep: 'audience' }));
    const user = renderWizard();

    await user.type(nameInput(), 'Sertões e Veredas');
    await user.type(screen.getByLabelText(/Vídeo de apresentação/), 'https://youtu.be/dQw4w9WgXcQ');

    expect(screen.getByRole('button', { name: /Reproduzir Pré-visualização do vídeo de apresentação/ })).toBeTruthy();
    expect(document.querySelector('iframe')).toBeNull();

    await user.click(continueButton());
    await waitFor(() =>
      expect(actions.saveDraftStepAction).toHaveBeenCalledWith('club-1', 'identity', {
        name: 'Sertões e Veredas',
        description: null,
        introVideoUrl: 'https://youtu.be/dQw4w9WgXcQ',
      }),
    );
  });

  test('CLUB_DRAFT_EXISTS loads the open draft and goes on with it instead of showing an error', async () => {
    const draft = draftView({ id: 'club-open' });
    actions.startDraftAction.mockResolvedValue({ ok: false, errors: ['CLUB_DRAFT_EXISTS'], details: [] });
    actions.currentDraftAction.mockResolvedValue({ ok: true, data: draft });
    actions.saveDraftStepAction.mockResolvedValue(saved({ ...draft, furthestStep: 'audience' }));
    const user = renderWizard();

    await user.type(nameInput(), 'Sertões e Veredas');
    await user.click(continueButton());

    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/clubs/new?step=audience'));
    expect(actions.saveDraftStepAction).toHaveBeenCalledWith('club-open', 'identity', expect.any(Object));
    expect(screen.queryByText('Não foi possível salvar')).toBeNull();
  });
  test('a taken address on a new club is not checked while typing; the first save answers it and it can be accepted', async () => {
    // As the API answers: the draft starts without an address, with the conflict, and the identity save (same name,
    // still no address) answers the conflict again.
    const draft = draftView({ name: 'Clube do Livro', slug: null });
    const conflict = { slug: 'clube-do-livro', suggestion: 'clube-do-livro-2' };
    actions.startDraftAction.mockResolvedValue(saved(draft, conflict));
    actions.saveDraftStepAction
      .mockResolvedValueOnce(saved(draft, conflict))
      .mockResolvedValueOnce(saved({ ...draft, slug: 'clube-do-livro-2', slugCustomized: true }));
    actions.checkSlugAction.mockResolvedValue({
      ok: true,
      data: { slug: 'clube-do-livro', available: false, suggestion: 'clube-do-livro-2' },
    });
    const user = renderWizard();

    await user.type(nameInput(), 'Clube do Livro');
    await new Promise((resolve) => setTimeout(resolve, 500));
    expect(actions.checkSlugAction).not.toHaveBeenCalled();
    expect((continueButton() as HTMLButtonElement).disabled).toBe(false);

    await user.click(continueButton());
    expect(
      await screen.findByText('O endereço literaclubs.com/clubs/clube-do-livro já é de outro clube.'),
    ).toBeTruthy();
    expect((continueButton() as HTMLButtonElement).disabled).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Usar sugestão clube-do-livro-2' }));

    await waitFor(() => expect((continueButton() as HTMLButtonElement).disabled).toBe(false));
    expect(actions.startDraftAction).toHaveBeenCalledTimes(1);
    expect(actions.saveDraftStepAction).toHaveBeenLastCalledWith('club-1', 'identity', {
      slug: 'clube-do-livro-2',
      advance: false,
    });
    expect(router.push).not.toHaveBeenCalled();
  });

  test('the conflict the start answers shows and blocks Continuar even when the save does not repeat it', async () => {
    const draft = draftView({ name: 'Clube do Livro', slug: null });
    actions.startDraftAction.mockResolvedValue(
      saved(draft, { slug: 'clube-do-livro', suggestion: 'clube-do-livro-2' }),
    );
    actions.saveDraftStepAction
      .mockResolvedValueOnce(saved(draft))
      .mockResolvedValueOnce(saved({ ...draft, slug: 'clube-do-livro-2', slugCustomized: true }));
    const user = renderWizard();

    await user.type(nameInput(), 'Clube do Livro');
    await user.click(continueButton());

    expect(
      await screen.findByText('O endereço literaclubs.com/clubs/clube-do-livro já é de outro clube.'),
    ).toBeTruthy();
    expect((continueButton() as HTMLButtonElement).disabled).toBe(true);
    expect(router.push).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Usar sugestão clube-do-livro-2' }));

    await waitFor(() => expect((continueButton() as HTMLButtonElement).disabled).toBe(false));
    expect(actions.saveDraftStepAction).toHaveBeenLastCalledWith('club-1', 'identity', {
      slug: 'clube-do-livro-2',
      advance: false,
    });
    expect(screen.getByText('clube-do-livro-2')).toBeTruthy();
  });
});

describe('step 1 of a draft', () => {
  test('a draft without an address shows none, not the one its name would give', () => {
    renderWizard({ draft: draftView({ name: 'Clube do Livro', slug: null }) });

    expect(screen.queryByText('clube-do-livro')).toBeNull();
    expect(screen.queryByText(/literaclubs\.com\/clubs\//)).toBeNull();
  });

  test('a slug conflict shows the suggestion and blocks Continuar until it is accepted', async () => {
    const draft = draftView({ name: 'Clube do Livro', slug: null });
    actions.saveDraftStepAction
      .mockResolvedValueOnce(saved(draft, { slug: 'clube-do-livro', suggestion: 'clube-do-livro-bh' }))
      .mockResolvedValueOnce(saved({ ...draft, slug: 'clube-do-livro-bh', slugCustomized: true }));
    const user = renderWizard({ draft });

    await user.click(continueButton());

    expect(
      await screen.findByText('O endereço literaclubs.com/clubs/clube-do-livro já é de outro clube.'),
    ).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
    expect((continueButton() as HTMLButtonElement).disabled).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Usar sugestão clube-do-livro-bh' }));

    await waitFor(() => expect((continueButton() as HTMLButtonElement).disabled).toBe(false));
    expect(actions.saveDraftStepAction).toHaveBeenLastCalledWith('club-1', 'identity', {
      slug: 'clube-do-livro-bh',
      advance: false,
    });
  });

  test('a rejected save keeps the typed values and "Tentar de novo" retries the same payload', async () => {
    const draft = draftView();
    actions.saveDraftStepAction.mockResolvedValue({ ok: false, errors: ['DEFAULT_API_ERROR'], details: [] });
    const user = renderWizard({ draft });

    await user.clear(nameInput());
    await user.type(nameInput(), 'Veredas');
    await user.click(continueButton());

    expect(await screen.findByText('Não foi possível salvar')).toBeTruthy();
    expect((nameInput() as HTMLInputElement).value).toBe('Veredas');

    await user.click(screen.getByRole('button', { name: 'Tentar de novo' }));

    await waitFor(() => expect(actions.saveDraftStepAction).toHaveBeenCalledTimes(2));
    const [first, second] = actions.saveDraftStepAction.mock.calls;
    expect(second).toEqual(first);
    expect(first).toEqual(['club-1', 'identity', { name: 'Veredas', description: null, introVideoUrl: null }]);
  });
});

describe('a later step', () => {
  test('an invalid step focuses the first error and still saves what is valid without advancing', async () => {
    const draft = draftView({ furthestStep: 'audience' });
    actions.saveDraftStepAction.mockResolvedValue(saved(draft));
    const user = renderWizard({ draft, step: 'audience' });

    await user.type(screen.getByRole('textbox', { name: /Cidade/ }), 'Belo Horizonte, MG');
    await user.click(continueButton());

    expect(await screen.findByText('Escolha o tipo de clube.')).toBeTruthy();
    await waitFor(() =>
      expect(actions.saveDraftStepAction).toHaveBeenCalledWith(
        'club-1',
        'audience',
        expect.objectContaining({ advance: false, city: 'Belo Horizonte, MG', primaryLanguage: 'pt' }),
      ),
    );
    const body = actions.saveDraftStepAction.mock.calls[0]?.[2] as Record<string, unknown>;
    expect('clubType' in body).toBe(false);
    expect(router.push).not.toHaveBeenCalled();
  });

  test('from the review, "Cancelar" goes back without saving', async () => {
    const draft = draftView({ furthestStep: 'review', clubType: 'general', primaryLanguage: 'pt', countryCode: 'BR' });
    const user = renderWizard({ draft, step: 'audience', fromReview: true });

    expect(screen.getByRole('button', { name: 'Salvar e voltar à revisão' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    expect(router.back).toHaveBeenCalled();
    expect(actions.saveDraftStepAction).not.toHaveBeenCalled();
  });
});
