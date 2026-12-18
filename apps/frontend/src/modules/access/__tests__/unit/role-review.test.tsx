import { useState, type ReactNode } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { PersonEffectDTO, ReviseRoleOutput, RoleChangePreviewDTO, RoleDetailDTO } from '@literaclubs/access';
import type { PlatformPermission } from '@literaclubs/shared';
import type { ReviseRoleRequest, RoleDraftRequest } from '../../data/access-api.client';
import type { ActionResult } from '../../data/access.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { RoleReview } from '../../components/role-review.component';
import { RoleDraftProvider, useRoleDraft } from '../../components/role-draft-provider.component';

type PreviewResult = ActionResult<RoleChangePreviewDTO>;
type ReviseResult = ActionResult<ReviseRoleOutput>;

const { previewRoleChangeAction, reviseRoleAction, router, toast, rebaseSpy, markAppliedSpy } = vi.hoisted(() => ({
  previewRoleChangeAction: vi.fn<(roleRef: string, draft: RoleDraftRequest) => Promise<PreviewResult>>(),
  reviseRoleAction: vi.fn<(roleRef: string, draft: ReviseRoleRequest) => Promise<ReviseResult>>(),
  router: {
    push: vi.fn<(href: string) => void>(),
    replace: vi.fn<(href: string) => void>(),
    back: vi.fn<() => void>(),
    refresh: vi.fn<() => void>(),
  },
  toast: vi.fn<(message: string) => void>(),
  rebaseSpy: vi.fn<(current: RoleDetailDTO) => void>(),
  markAppliedSpy: vi.fn<() => void>(),
}));

vi.mock('@/modules/access/data/access.actions', () => ({ previewRoleChangeAction, reviseRoleAction }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));
// The real draft, with spies on the two calls the review makes on it.
vi.mock('../../components/role-draft-provider.component', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../components/role-draft-provider.component')>();
  return {
    ...actual,
    useRoleDraft: () => {
      const draft = actual.useRoleDraft();
      return {
        ...draft,
        rebase: (current: RoleDetailDTO) => {
          rebaseSpy(current);
          draft.rebase(current);
        },
        markApplied: () => {
          markAppliedSpy();
          draft.markApplied();
        },
      };
    },
  };
});

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  for (const spy of [previewRoleChangeAction, reviseRoleAction, toast, rebaseSpy, markAppliedSpy]) spy.mockReset();
  for (const spy of Object.values(router)) spy.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

const superAdmin = {
  ref: 'super_admin',
  id: '00000000-0000-4000-8000-0000000000a1',
  key: 'super_admin',
  name: 'Super admin',
} as const;
const operations = {
  ref: 'ops_admin',
  id: '00000000-0000-4000-8000-0000000000a3',
  key: 'ops_admin',
  name: 'Operações',
} as const;

const moderator: RoleDetailDTO = {
  ref: 'moderator',
  id: '00000000-0000-4000-8000-0000000000a2',
  key: 'moderator',
  name: 'Moderação',
  description: 'Cuida das denúncias e do que aparece nos clubes.',
  isSystem: true,
  permissions: ['reports.review', 'content.hide', 'account.warn', 'account.suspend', 'club.suspend', 'links.manage'],
  lockedPermissions: [],
  unavailablePermissions: ['roles.manage'],
  assignable: true,
  version: 4,
  peopleCount: 5,
  updatedAt: '2026-11-28T12:00:00.000Z',
  updatedBy: { id: '00000000-0000-4000-8000-000000000003', name: 'Helena Duarte' },
};

/** Someone else took "Suspender clubes" out of Moderação at 14:32 (Brasília) while I edited. */
const moderatorV2: RoleDetailDTO = {
  ...moderator,
  permissions: moderator.permissions.filter((permission) => permission !== 'club.suspend'),
  version: 5,
  updatedAt: '2026-12-03T17:32:00.000Z',
  updatedBy: { id: '00000000-0000-4000-8000-000000000002', name: 'Tomás Ribeiro' },
};

const opsAdmin: RoleDetailDTO = {
  ...moderator,
  ...operations,
  description: 'Cuida da operação da plataforma.',
  permissions: [...moderator.permissions, 'account.ban', 'account.view_personal', 'data_requests.handle'],
  version: 7,
  peopleCount: 3,
};

const moderatorRef = { ref: moderator.ref, id: moderator.id, key: 'moderator', name: moderator.name } as const;

function person(name: string, index: number, effect: Partial<PersonEffectDTO>): PersonEffectDTO {
  return {
    account: {
      id: `00000000-0000-4000-8000-00000000010${index}`,
      name,
      email: `p${index}@exemplo.com`,
      locale: 'pt-BR',
      createdAt: '2025-03-01T12:00:00.000Z',
    },
    gains: [],
    losses: [],
    coveredBy: [],
    opensPanelBefore: true,
    opensPanelAfter: true,
    ...effect,
  };
}

const C3_GAINS: PlatformPermission[] = ['account.ban', 'account.view_personal', 'metrics.view'];
const C3_TOGGLES: PlatformPermission[] = [...C3_GAINS, 'links.manage'];

const c3Preview: RoleChangePreviewDTO = {
  role: moderatorRef,
  version: 4,
  added: C3_GAINS,
  removed: ['links.manage'],
  permissionCounts: [
    {
      permission: 'account.ban',
      change: 'added',
      grantedBy: [superAdmin, operations],
      holdersBefore: 4,
      holdersAfter: 8,
    },
    {
      permission: 'account.view_personal',
      change: 'added',
      grantedBy: [superAdmin, operations],
      holdersBefore: 4,
      holdersAfter: 8,
    },
    {
      permission: 'metrics.view',
      change: 'added',
      grantedBy: [superAdmin, operations],
      holdersBefore: 4,
      holdersAfter: 8,
    },
    {
      permission: 'links.manage',
      change: 'removed',
      grantedBy: [superAdmin, moderatorRef, operations],
      holdersBefore: 8,
      holdersAfter: 4,
    },
  ],
  people: [
    person('Joana Bastos', 1, { gains: C3_GAINS, losses: ['links.manage'] }),
    person('Luiza Almeida', 2, { gains: C3_GAINS, losses: ['links.manage'] }),
    person('Rosa Figueiredo', 3, { gains: C3_GAINS, losses: ['links.manage'] }),
    person('Benedito Santos', 4, { gains: C3_GAINS, losses: ['links.manage'] }),
    person('Caio Nishimura', 5, { coveredBy: [operations] }),
  ],
  peopleTotal: 5,
  peopleChanging: 4,
  confirmation: { required: true, gained: ['account.view_personal'], lost: [] },
};

const c4Preview: RoleChangePreviewDTO = {
  role: operations,
  version: 7,
  added: [],
  removed: ['data_requests.handle'],
  permissionCounts: [
    {
      permission: 'data_requests.handle',
      change: 'removed',
      grantedBy: [superAdmin, operations],
      holdersBefore: 4,
      holdersAfter: 2,
    },
  ],
  people: [
    person('Caio Nishimura', 5, { losses: ['data_requests.handle'] }),
    person('Marina Couto', 6, { losses: ['data_requests.handle'] }),
    person('Tomás Ribeiro', 7, { coveredBy: [superAdmin] }),
  ],
  peopleTotal: 3,
  peopleChanging: 2,
  confirmation: { required: true, gained: [], lost: ['data_requests.handle'] },
};

/**
 * Makes the draft the way the person left it on the draft page, then opens the review. Once open, the review
 * stays mounted (as the page does) even if the draft turns clean.
 */
function DraftSetup({ toggles, children }: { toggles: PlatformPermission[]; children: ReactNode }) {
  const { isDirty, togglePermission } = useRoleDraft();
  const [opened, setOpened] = useState(false);
  if (isDirty && !opened) setOpened(true);
  return opened ? (
    children
  ) : (
    <button type="button" onClick={() => toggles.forEach(togglePermission)}>
      editar o rascunho
    </button>
  );
}

type ReviewSetup = {
  role?: RoleDetailDTO;
  toggles?: PlatformPermission[];
  preview?: RoleChangePreviewDTO;
  previewResult?: PreviewResult;
};

async function renderReview({ role = moderator, toggles = C3_TOGGLES, preview, previewResult }: ReviewSetup) {
  previewRoleChangeAction.mockResolvedValue(previewResult ?? { ok: true, data: preview ?? c3Preview });
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <RoleDraftProvider role={role}>
        <DraftSetup toggles={toggles}>
          <RoleReview />
        </DraftSetup>
      </RoleDraftProvider>
    </NextIntlClientProvider>,
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: 'editar o rascunho' }));
  return user;
}

async function userClick(element: HTMLElement) {
  await userEvent.setup().click(element);
}

test('C3: what changes, for whom, the confirmation and the reason', async () => {
  await renderReview({ preview: c3Preview });

  expect(screen.getByRole('heading', { level: 1, name: 'Revisar mudanças em Moderação' })).toBeTruthy();
  expect((await screen.findByText(/3 permissões entram/)).closest('p')?.textContent).toBe(
    '3 permissões entram, 1 sai. 4 pessoas mudam de acesso.',
  );
  expect(screen.getByText('Nada foi gravado ainda. Ao aplicar, vale na hora.')).toBeTruthy();

  const table = screen.getByRole('table');
  const ban = within(table).getByText('Banir contas').closest('tr') as HTMLElement;
  expect(within(ban).getByText('Super admin e Operações')).toBeTruthy();
  expect(ban.textContent).toContain('4 → 8');
  expect(within(table).getByText('Dados pessoais')).toBeTruthy();

  const joana = screen.getByText('Joana Bastos').closest('li') as HTMLElement;
  expect(within(joana).getByText('JB')).toBeTruthy();
  expect(joana.textContent).toContain(
    'Ganha “Banir contas”, “Ver dados pessoais” e “Ver métricas da plataforma”. Perde “Gerenciar links verificados”.',
  );
  expect(screen.getByText('Nada muda: já tem tudo isso pelo papel Operações.')).toBeTruthy();
  expect(screen.getByText('5 pessoas têm o papel Moderação')).toBeTruthy();

  expect(
    screen.getByRole('checkbox', {
      name: 'Confirmo que Joana Bastos, Luiza Almeida, Rosa Figueiredo e Benedito Santos passam a ter “Ver dados pessoais”.',
    }),
  ).toBeTruthy();
  expect(screen.getByLabelText('Motivo (opcional)').getAttribute('maxlength')).toBe('500');
});

test('Apply stays disabled until the confirmation is checked', async () => {
  await renderReview({ preview: c3Preview });
  const apply = await screen.findByRole('button', { name: 'Aplicar 4 mudanças' });
  expect(apply.hasAttribute('disabled')).toBe(true);
  await userClick(screen.getByRole('checkbox', { name: /Confirmo que/ }));
  expect(apply.hasAttribute('disabled')).toBe(false);
});

test('applying sends the version read, the confirmation and the reason, then goes back to the list', async () => {
  reviseRoleAction.mockResolvedValue({ ok: true, data: { role: moderatorRef, version: 5, peopleChanging: 4 } });
  const user = await renderReview({ preview: c3Preview });
  await user.click(await screen.findByRole('checkbox', { name: /Confirmo que/ }));
  await user.type(screen.getByLabelText('Motivo (opcional)'), '  A moderação passa a cuidar dos banimentos.  ');
  await user.click(screen.getByRole('button', { name: 'Aplicar 4 mudanças' }));

  expect(reviseRoleAction).toHaveBeenCalledWith('moderator', {
    name: moderator.name,
    description: moderator.description,
    permissions: [
      'reports.review',
      'content.hide',
      'account.warn',
      'account.suspend',
      'account.ban',
      'club.suspend',
      'account.view_personal',
      'metrics.view',
    ],
    expectedVersion: 4,
    confirmed: true,
    reason: 'A moderação passa a cuidar dos banimentos.',
  });
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/admin/roles'));
  expect(toast).toHaveBeenCalledWith('Mudanças aplicadas em Moderação. 4 pessoas já estão com o acesso novo.');
  expect(markAppliedSpy).toHaveBeenCalled();
  expect(router.refresh).toHaveBeenCalled();
  // Applied, the draft is clean: the review does not send the person back to it.
  expect(router.replace).not.toHaveBeenCalled();
  // While the list loads, the review stays as it was, and going back to the draft is off.
  expect(screen.getByText('Joana Bastos')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Voltar e editar' }).hasAttribute('disabled')).toBe(true);
});

test('C4: a sensitive removal asks for the confirmation and applies with "Aplicar e remover"', async () => {
  await renderReview({ role: opsAdmin, toggles: ['data_requests.handle'], preview: c4Preview });

  const apply = await screen.findByRole('button', { name: 'Aplicar e remover' });
  expect(apply.className).toContain('bg-destructive');
  expect(screen.getByText(/1 permissão sai/).closest('p')?.textContent).toBe(
    '1 permissão sai. 2 pessoas perdem o acesso.',
  );
  expect(screen.getByText('Depois disso, “Atender pedidos de dados” fica só com Super admin: 2 pessoas.')).toBeTruthy();
  expect(screen.getByText('Nada muda: continua pelo papel Super admin.')).toBeTruthy();

  expect(apply.hasAttribute('disabled')).toBe(true);
  await userClick(
    screen.getByRole('checkbox', {
      name: 'Confirmo que Caio Nishimura e Marina Couto deixam de ter “Atender pedidos de dados”.',
    }),
  );
  expect(apply.hasAttribute('disabled')).toBe(false);
});

test('a role nobody holds still asks to confirm the sensitive permission it gains', async () => {
  await renderReview({
    toggles: ['account.view_personal'],
    preview: {
      ...c3Preview,
      added: ['account.view_personal'],
      removed: [],
      permissionCounts: [c3Preview.permissionCounts[1]],
      people: [],
      peopleTotal: 0,
      peopleChanging: 0,
    },
  });
  expect(
    await screen.findByRole('checkbox', { name: 'Confirmo que o papel Moderação passa a dar “Ver dados pessoais”.' }),
  ).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Aplicar 1 mudança' }).hasAttribute('disabled')).toBe(true);
});

test('a conflict shows the notice and reloads the new version under my draft', async () => {
  await renderReview({ previewResult: { ok: false, errors: ['ROLE_VERSION_CONFLICT'], details: [moderatorV2] } });
  const notice = await screen.findByRole('alert');
  expect(notice.textContent).toContain('Tomás Ribeiro alterou Moderação às 14:32, enquanto você editava.');
  expect(notice.textContent).toContain('Saiu “Suspender clubes”.');
  expect(notice.textContent).toContain('Seu rascunho, com 4 mudanças, continua aqui.');
  expect(screen.queryByRole('button', { name: /Aplicar/ })).toBeNull();

  previewRoleChangeAction.mockResolvedValue({ ok: true, data: { ...c3Preview, version: 5 } });
  await userClick(await screen.findByRole('button', { name: 'Carregar versão nova com o meu rascunho' }));
  expect(rebaseSpy).toHaveBeenCalledWith(moderatorV2);
  expect(await screen.findByRole('button', { name: 'Aplicar 4 mudanças' })).toBeTruthy();
  expect(previewRoleChangeAction).toHaveBeenLastCalledWith(
    'moderator',
    expect.objectContaining({ expectedVersion: 5 }),
  );
  expect(screen.queryByText(/enquanto você editava/)).toBeNull();
});

test('a conflict when applying shows the notice; "Descartar o meu rascunho" goes back to a clean draft', async () => {
  reviseRoleAction.mockResolvedValue({ ok: false, errors: ['ROLE_VERSION_CONFLICT'], details: [moderatorV2] });
  const user = await renderReview({ preview: c3Preview });
  await user.click(await screen.findByRole('checkbox', { name: /Confirmo que/ }));
  await user.click(screen.getByRole('button', { name: 'Aplicar 4 mudanças' }));

  expect((await screen.findByRole('alert')).textContent).toContain('Tomás Ribeiro alterou Moderação às 14:32');
  await user.click(screen.getByRole('button', { name: 'Descartar o meu rascunho' }));
  expect(router.back).toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
  expect(toast).not.toHaveBeenCalled();
});

test('another error when applying is translated by its code', async () => {
  reviseRoleAction.mockResolvedValue({ ok: false, errors: ['ROLE_NAME_TOO_LONG'], details: [] });
  const user = await renderReview({ preview: c3Preview });
  await user.click(await screen.findByRole('checkbox', { name: /Confirmo que/ }));
  await user.click(screen.getByRole('button', { name: 'Aplicar 4 mudanças' }));
  expect((await screen.findByRole('alert')).textContent).toBe(ptBR.errors.ROLE_NAME_TOO_LONG);
  expect(router.push).not.toHaveBeenCalled();
});

test('"Voltar e editar" goes back to the draft without asking', async () => {
  const user = await renderReview({ preview: c3Preview });
  await user.click(await screen.findByRole('button', { name: 'Voltar e editar' }));
  expect(router.back).toHaveBeenCalled();
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

test('leaving the review through "Sair e descartar" goes where the person chose, not back to the draft', async () => {
  const user = await renderReview({ preview: c3Preview });
  await screen.findByRole('button', { name: 'Aplicar 4 mudanças' });

  await user.click(screen.getByRole('link', { name: 'Papéis e permissões' }));
  const dialog = screen.getByRole('alertdialog', { name: 'Sair e descartar o rascunho?' });
  await user.click(within(dialog).getByRole('button', { name: 'Sair e descartar' }));

  expect(router.push).toHaveBeenCalledWith('/admin/roles');
  expect(router.replace).not.toHaveBeenCalled();
});

test('loading the new version when it already holds my changes leaves nothing to review: back to the draft', async () => {
  const sameAsMine: RoleDetailDTO = { ...moderatorV2, permissions: ['account.ban'] };
  const user = await renderReview({
    role: { ...moderator, permissions: [] },
    toggles: ['account.ban'],
    previewResult: { ok: false, errors: ['ROLE_VERSION_CONFLICT'], details: [sameAsMine] },
  });
  await user.click(await screen.findByRole('button', { name: 'Carregar versão nova com o meu rascunho' }));
  expect(rebaseSpy).toHaveBeenCalledWith(sameAsMine);
  expect(router.replace).toHaveBeenCalledWith('/admin/roles/moderator');
});

test('without a draft to review, the review sends the person back to the draft', () => {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <RoleDraftProvider role={moderator}>
        <RoleReview />
      </RoleDraftProvider>
    </NextIntlClientProvider>,
  );
  expect(router.replace).toHaveBeenCalledWith('/admin/roles/moderator');
});

test('a permission key this build does not know is shown by its key, without breaking the page', async () => {
  const unknown = 'reports.export' as PlatformPermission;
  await renderReview({
    preview: {
      ...c3Preview,
      permissionCounts: [
        ...c3Preview.permissionCounts,
        { permission: unknown, change: 'added', grantedBy: [superAdmin], holdersBefore: 2, holdersAfter: 6 },
      ],
      people: [person('Joana Bastos', 1, { gains: [unknown] }), ...c3Preview.people.slice(1)],
    },
  });
  expect(await screen.findByRole('button', { name: 'Aplicar 4 mudanças' })).toBeTruthy();
  expect(within(screen.getByRole('table')).getByText('reports.export')).toBeTruthy();
  expect((screen.getByText('Joana Bastos').closest('li') as HTMLElement).textContent).toContain(
    'Ganha “reports.export”.',
  );
});
