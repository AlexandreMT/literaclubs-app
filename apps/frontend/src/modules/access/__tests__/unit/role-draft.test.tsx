import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { DeleteRoleOutput, PersonEffectDTO, RoleChangePreviewDTO, RoleDetailDTO } from '@literaclubs/access';
import { PLATFORM_PERMISSIONS, type PlatformPermission } from '@literaclubs/shared';
import type { ConfirmationRequest, RoleDraftRequest } from '../../data/access-api.client';
import type { ActionResult } from '../../data/access.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { RoleDraftEditor } from '../../components/role-draft.component';
import { RoleDraftProvider } from '../../components/role-draft-provider.component';

const { previewRoleChangeAction, deleteRoleAction, push, refresh } = vi.hoisted(() => ({
  previewRoleChangeAction:
    vi.fn<(roleRef: string, draft: RoleDraftRequest) => Promise<ActionResult<RoleChangePreviewDTO>>>(),
  deleteRoleAction:
    vi.fn<(roleRef: string, confirmation: ConfirmationRequest) => Promise<ActionResult<DeleteRoleOutput>>>(),
  push: vi.fn<(href: string) => void>(),
  refresh: vi.fn<() => void>(),
}));

vi.mock('@/modules/access/data/access.actions', () => ({ previewRoleChangeAction, deleteRoleAction }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }));
vi.mock('sonner', () => ({ toast: vi.fn() }));

beforeEach(() => {
  document.documentElement.lang = 'pt-BR';
  previewRoleChangeAction.mockReset();
  deleteRoleAction.mockReset();
  push.mockReset();
  refresh.mockReset();
});

afterEach(() => {
  document.documentElement.lang = '';
});

const MODERATOR_PERMISSIONS: PlatformPermission[] = [
  'reports.review',
  'content.hide',
  'account.warn',
  'account.suspend',
  'club.suspend',
  'links.manage',
];

const moderator: RoleDetailDTO = {
  ref: 'moderator',
  id: '00000000-0000-4000-8000-0000000000a2',
  key: 'moderator',
  name: 'Moderação',
  description: 'Cuida das denúncias e do que aparece nos clubes.',
  isSystem: true,
  permissions: MODERATOR_PERMISSIONS,
  lockedPermissions: [],
  unavailablePermissions: ['roles.manage'],
  assignable: true,
  version: 4,
  peopleCount: 5,
  updatedAt: '2026-11-28T12:00:00.000Z',
  updatedBy: { id: '00000000-0000-4000-8000-000000000003', name: 'Helena Duarte' },
};

const curation: RoleDetailDTO = {
  ...moderator,
  ref: '00000000-0000-4000-8000-0000000000c1',
  id: '00000000-0000-4000-8000-0000000000c1',
  key: null,
  name: 'Curadoria de catálogo',
  description: 'Mantém obras, edições e gêneros em ordem.',
  isSystem: false,
  permissions: ['catalog.review', 'catalog.edit', 'genres.manage'],
  version: 1,
  peopleCount: 1,
};

const operations = {
  ref: 'ops_admin',
  id: '00000000-0000-4000-8000-0000000000a3',
  key: 'ops_admin',
  name: 'Operações',
} as const;
const superAdmin = {
  ref: 'super_admin',
  id: '00000000-0000-4000-8000-0000000000a1',
  key: 'super_admin',
  name: 'Super admin',
} as const;
const roleRef = { ref: moderator.ref, id: moderator.id, key: 'moderator', name: moderator.name } as const;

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

const C2_GAINS: PlatformPermission[] = ['account.ban', 'account.view_personal', 'metrics.view'];

const c2Preview: RoleChangePreviewDTO = {
  role: roleRef,
  version: 4,
  added: C2_GAINS,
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
      grantedBy: [superAdmin, roleRef, operations],
      holdersBefore: 8,
      holdersAfter: 4,
    },
  ],
  people: [
    person('Joana Bastos', 1, { gains: C2_GAINS, losses: ['links.manage'] }),
    person('Luiza Almeida', 2, { gains: C2_GAINS, losses: ['links.manage'] }),
    person('Rosa Figueiredo', 3, { gains: C2_GAINS, losses: ['links.manage'] }),
    person('Benedito Santos', 4, { gains: C2_GAINS, losses: ['links.manage'] }),
    person('Caio Nishimura', 5, { coveredBy: [operations] }),
  ],
  peopleTotal: 5,
  peopleChanging: 4,
  confirmation: { required: true, gained: ['account.view_personal'], lost: [] },
};

function renderDraft(role: RoleDetailDTO) {
  render(
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <RoleDraftProvider role={role}>
        <RoleDraftEditor />
      </RoleDraftProvider>
    </NextIntlClientProvider>,
  );
  return userEvent.setup();
}

function rowOf(name: RegExp): HTMLElement {
  return screen.getByRole('checkbox', { name }).closest('li') as HTMLElement;
}

test('C2: each change writes its effect in the margin and the bar sums up the draft', async () => {
  previewRoleChangeAction.mockResolvedValue({ ok: true, data: c2Preview });
  const user = renderDraft(moderator);
  expect(screen.getByRole('button', { name: /Revisar mudanças/ }).hasAttribute('disabled')).toBe(true);

  for (const name of [
    /Banir contas/,
    /Ver dados pessoais/,
    /Ver métricas da plataforma/,
    /Gerenciar links verificados/,
  ]) {
    await user.click(screen.getByRole('checkbox', { name }));
  }

  expect(await within(rowOf(/Banir contas/)).findByText('+4 pessoas')).toBeTruthy();
  expect(within(rowOf(/Banir contas/)).getByText('Caio Nishimura já tinha, por Operações.')).toBeTruthy();
  expect(within(rowOf(/Ver dados pessoais/)).getByText('Pede confirmação na revisão.')).toBeTruthy();
  expect(within(rowOf(/Gerenciar links verificados/)).getByText('−4 pessoas')).toBeTruthy();
  expect(
    within(rowOf(/Gerenciar links verificados/)).getByText('Caio Nishimura continua, por Operações.'),
  ).toBeTruthy();

  expect(screen.getByText('Rascunho: 3 entram, 1 sai')).toBeTruthy();
  expect(screen.getByText('· 4 das 5 pessoas mudam de acesso · nada foi gravado')).toBeTruthy();
  expect(screen.getByRole('link', { name: /Revisar mudanças/ }).getAttribute('href')).toBe(
    '/admin/roles/moderator/review',
  );

  const sent = previewRoleChangeAction.mock.lastCall;
  expect(sent?.[0]).toBe('moderator');
  expect(sent?.[1].expectedVersion).toBe(4);
  expect(sent?.[1].permissions).toEqual([
    'reports.review',
    'content.hide',
    'account.warn',
    'account.suspend',
    'account.ban',
    'club.suspend',
    'account.view_personal',
    'metrics.view',
  ]);
});

test('"Descartar" brings the stored role back', async () => {
  previewRoleChangeAction.mockResolvedValue({ ok: true, data: c2Preview });
  const user = renderDraft(moderator);
  await user.click(screen.getByRole('checkbox', { name: /Banir contas/ }));
  await user.click(screen.getByRole('button', { name: 'Descartar' }));
  expect(screen.getByRole('checkbox', { name: /Banir contas/ }).getAttribute('aria-checked')).toBe('false');
  expect(screen.getByText('Nenhuma mudança no rascunho')).toBeTruthy();
});

test('a name error from the preview lands on the name field', async () => {
  previewRoleChangeAction.mockResolvedValue({ ok: false, errors: ['ROLE_NAME_TOO_SHORT'], details: [] });
  const user = renderDraft(moderator);
  await user.clear(screen.getByLabelText('Nome'));
  await user.type(screen.getByLabelText('Nome'), 'M');
  expect(await screen.findByText(ptBR.errors.ROLE_NAME_TOO_SHORT)).toBeTruthy();
});

test('a system role shows its key and has no "Apagar"', () => {
  renderDraft(moderator);
  expect(screen.getByText('moderator')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /Apagar papel/ })).toBeNull();
});

test('a role that takes no permission shows the whole list disabled with a notice', () => {
  renderDraft({ ...moderator, permissions: [], unavailablePermissions: [...PLATFORM_PERMISSIONS] });
  expect(screen.getByText(ptBR.access.draft.noPermissionsNotice)).toBeTruthy();
  expect(screen.getAllByRole('checkbox').every((box) => box.hasAttribute('disabled'))).toBe(true);
});

test('C6: the delete section comes before the sticky bar, so the bar stays the last thing on the page', () => {
  previewRoleChangeAction.mockResolvedValue({ ok: true, data: c2Preview });
  renderDraft(curation);
  const section = screen.getByRole('heading', { name: 'Apagar este papel' });
  const bar = screen.getByRole('button', { name: 'Descartar' });
  expect(section.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test('C6: deleting a team role shows who loses it and sends the confirmation', async () => {
  previewRoleChangeAction.mockResolvedValue({
    ok: true,
    data: {
      ...c2Preview,
      role: { ref: curation.ref, id: curation.id, key: null, name: curation.name },
      added: [],
      removed: ['catalog.review', 'catalog.edit', 'genres.manage'],
      permissionCounts: [],
      people: [person('Luiza Almeida', 2, { losses: ['catalog.review', 'catalog.edit', 'genres.manage'] })],
      peopleTotal: 1,
      peopleChanging: 1,
      confirmation: { required: false, gained: [], lost: [] },
    },
  });
  deleteRoleAction.mockResolvedValue({ ok: true, data: { affected: [] } });
  const user = renderDraft(curation);

  await user.click(screen.getByRole('button', { name: /Apagar papel/ }));
  const dialog = screen.getByRole('alertdialog', { name: 'Apagar Curadoria de catálogo?' });
  expect(await within(dialog).findByText(/1 pessoa perde o papel: Luiza Almeida\./)).toBeTruthy();
  expect(previewRoleChangeAction).toHaveBeenLastCalledWith(curation.ref, {
    name: curation.name,
    description: curation.description,
    permissions: [],
    expectedVersion: 1,
  });

  await user.click(within(dialog).getByRole('button', { name: /Apagar papel/ }));
  expect(deleteRoleAction).toHaveBeenCalledWith(curation.ref, { confirmed: true });
  expect(push).toHaveBeenCalledWith('/admin/roles');
});

test('C6: the delete dialog names who loses a sensitive permission, with the verb agreeing', async () => {
  previewRoleChangeAction.mockResolvedValue({
    ok: true,
    data: {
      ...c2Preview,
      role: { ref: curation.ref, id: curation.id, key: null, name: curation.name },
      added: [],
      removed: ['account.view_personal'],
      permissionCounts: [],
      people: [
        person('Luiza Almeida', 2, { losses: ['account.view_personal'] }),
        person('Caio Nishimura', 3, {
          coveredBy: [{ ref: 'ops_admin', id: 'r-ops', key: 'ops_admin', name: 'Operações' }],
        }),
      ],
      peopleTotal: 2,
      peopleChanging: 1,
      confirmation: { required: true, gained: [], lost: ['account.view_personal'] },
    },
  });
  const user = renderDraft(curation);

  await user.click(screen.getByRole('button', { name: /Apagar papel/ }));
  const dialog = screen.getByRole('alertdialog', { name: 'Apagar Curadoria de catálogo?' });
  expect(await within(dialog).findByText('Luiza Almeida deixa de ter “Ver dados pessoais”.')).toBeTruthy();
});

test('"Sair e descartar" leaves and drops the draft, so coming back starts from the stored role', async () => {
  previewRoleChangeAction.mockResolvedValue({ ok: true, data: c2Preview });
  const user = renderDraft(moderator);
  await user.click(screen.getByRole('checkbox', { name: /Banir contas/ }));

  await user.click(screen.getByRole('link', { name: 'Papéis e permissões' }));
  const dialog = screen.getByRole('alertdialog', { name: 'Sair e descartar o rascunho?' });
  expect(within(dialog).getByText('A mudança em Moderação ainda não foi aplicada e vai se perder.')).toBeTruthy();
  await user.click(within(dialog).getByRole('button', { name: 'Sair e descartar' }));

  expect(push).toHaveBeenCalledWith('/admin/roles');
  expect(screen.getByRole('checkbox', { name: /Banir contas/ }).getAttribute('aria-checked')).toBe('false');
});
