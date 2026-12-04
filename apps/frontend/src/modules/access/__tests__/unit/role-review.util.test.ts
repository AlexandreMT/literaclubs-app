import { describe, expect, test } from 'vitest';
import type { PersonEffectDTO, RoleChangePreviewDTO, RoleDetailDTO } from '@literaclubs/access';
import type { PlatformPermission } from '@literaclubs/shared';
import {
  confirmationPartiesOf,
  conflictChangesOf,
  initialsOf,
  lowerFirst,
  remainingHoldersOf,
  summarizePreview,
} from '../../data/role-review.util';

const superAdmin = {
  ref: 'super_admin',
  id: '00000000-0000-4000-8000-0000000000a1',
  key: 'super_admin',
  name: 'Super admin',
} as const;
const moderatorRef = {
  ref: 'moderator',
  id: '00000000-0000-4000-8000-0000000000a2',
  key: 'moderator',
  name: 'Moderação',
} as const;
const operations = {
  ref: 'ops_admin',
  id: '00000000-0000-4000-8000-0000000000a3',
  key: 'ops_admin',
  name: 'Operações',
} as const;

function person(name: string, index: number, effect: Partial<PersonEffectDTO>): PersonEffectDTO {
  return {
    account: {
      id: `00000000-0000-4000-8000-00000000010${index}`,
      name,
      email: `p${index}@exemplo.com`,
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
    person('Caio Nishimura', 5, { coveredBy: [operations] }),
  ],
  peopleTotal: 3,
  peopleChanging: 2,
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

test('C3: four changes, plain apply, needs confirmation for personal data', () =>
  expect(summarizePreview(c3Preview)).toEqual({ changeCount: 4, applyKind: 'apply', needsConfirmation: true }));

test('C4: a sensitive removal turns the button into "apply and remove"', () =>
  expect(summarizePreview(c4Preview).applyKind).toBe('applyAndRemove'));

test('lowerFirst follows the locale', () => expect(lowerFirst('Banir contas', 'pt-BR')).toBe('banir contas'));

test('lowerFirst keeps an empty text and the rest of the text as it is', () => {
  expect(lowerFirst('', 'pt-BR')).toBe('');
  expect(lowerFirst('Ver dados de IA', 'pt-BR')).toBe('ver dados de IA');
});

test('initialsOf takes the first and the last name', () => {
  expect(initialsOf('Joana Bastos', 'pt-BR')).toBe('JB');
  expect(initialsOf('Maria da Silva Couto', 'pt-BR')).toBe('MC');
  expect(initialsOf('  élio ', 'pt-BR')).toBe('É');
  expect(initialsOf('', 'pt-BR')).toBe('');
});

describe('remainingHoldersOf', () => {
  test('C4: a removed permission that stays with other roles names them and counts who keeps it', () =>
    expect(remainingHoldersOf(c4Preview)).toEqual([
      { permission: 'data_requests.handle', roles: [superAdmin], people: 2 },
    ]));

  test('added permissions and removals nobody keeps are left out', () => {
    const nobodyKeeps: RoleChangePreviewDTO = {
      ...c4Preview,
      permissionCounts: [{ ...c4Preview.permissionCounts[0], grantedBy: [operations], holdersAfter: 0 }],
    };
    expect(remainingHoldersOf(nobodyKeeps)).toEqual([]);
    expect(remainingHoldersOf(c3Preview).map((entry) => entry.permission)).toEqual(['links.manage']);
  });
});

describe('confirmationPartiesOf', () => {
  test('C3: who gains the guarded permission', () =>
    expect(confirmationPartiesOf(c3Preview)).toEqual({
      gained: { permissions: ['account.view_personal'], people: ['Joana Bastos', 'Luiza Almeida'] },
      lost: { permissions: [], people: [] },
    }));

  test('C4: who loses it; someone who keeps it through another role is not named', () =>
    expect(confirmationPartiesOf(c4Preview).lost).toEqual({
      permissions: ['data_requests.handle'],
      people: ['Caio Nishimura', 'Marina Couto'],
    }));
});

test('conflictChangesOf: what the other person changed between the version I read and the current one', () => {
  const original = {
    permissions: ['reports.review', 'club.suspend'],
    name: 'Moderação',
    description: 'Cuida das denúncias.',
  } satisfies Pick<RoleDetailDTO, 'permissions' | 'name' | 'description'>;
  expect(conflictChangesOf(original, { ...original, permissions: ['reports.review', 'metrics.view'] })).toEqual({
    added: ['metrics.view'],
    removed: ['club.suspend'],
    textChanged: false,
  });
  expect(conflictChangesOf(original, { ...original, name: 'Moderação geral' })).toEqual({
    added: [],
    removed: [],
    textChanged: true,
  });
});
