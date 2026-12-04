import { describe, expect, test } from 'vitest';
import type { RoleDetailDTO } from '@literaclubs/access';
import type { PlatformPermission } from '@literaclubs/shared';
import {
  countChanges,
  diffPermissions,
  draftOf,
  isDraftDirty,
  rebaseDraft,
  type RoleDraft,
} from '../../data/role-draft.util';

const MODERATOR_ID = '00000000-0000-4000-8000-0000000000a2';

function role(
  permissions: PlatformPermission[],
  version = 1,
  text: { name: string; description: string } = { name: 'Moderação', description: 'Cuida das denúncias.' },
): RoleDetailDTO {
  return {
    ref: 'moderator',
    id: MODERATOR_ID,
    key: 'moderator',
    name: text.name,
    description: text.description,
    isSystem: true,
    permissions,
    lockedPermissions: [],
    unavailablePermissions: ['roles.manage'],
    assignable: true,
    version,
    peopleCount: 5,
    updatedAt: '2026-11-28T12:00:00.000Z',
    updatedBy: null,
  };
}

const orig: RoleDraft = draftOf(role(['reports.review', 'links.manage']));

test('diffPermissions', () =>
  expect(diffPermissions(['reports.review', 'links.manage'], ['reports.review', 'account.ban'])).toEqual({
    added: ['account.ban'],
    removed: ['links.manage'],
  }));

test('rebaseDraft puts my changes on top of the new version', () => {
  const draft: RoleDraft = { ...orig, permissions: ['reports.review', 'account.ban'] }; // −links.manage +account.ban
  expect(
    rebaseDraft(
      role(['reports.review', 'links.manage']),
      draft,
      role(['reports.review', 'links.manage', 'metrics.view'], 2),
    ).permissions,
  ).toEqual(['reports.review', 'account.ban', 'metrics.view']);
});

test('rebaseDraft keeps the name I typed and takes the new description I did not touch', () => {
  const out = rebaseDraft(
    role([], 1, { name: 'A', description: 'x' }),
    { name: 'B', description: 'x', permissions: [] },
    role([], 2, { name: 'A', description: 'y' }),
  );
  expect([out.name, out.description]).toEqual(['B', 'y']);
});

test('rebaseDraft does not add twice a permission the new version already gave', () => {
  const draft: RoleDraft = { ...orig, permissions: ['reports.review', 'links.manage', 'account.ban'] };
  const current = role(['reports.review', 'links.manage', 'account.ban'], 2);
  expect(rebaseDraft(role(['reports.review', 'links.manage']), draft, current).permissions).toEqual([
    'reports.review',
    'account.ban',
    'links.manage',
  ]);
});

describe('a key this build does not know yet', () => {
  const unknown = 'reports.escalate' as PlatformPermission;

  test('stays in the draft untouched, so applying never takes it out of the role', () => {
    const draft = draftOf(role(['reports.review', unknown]));
    expect(draft.permissions).toEqual(['reports.review', unknown]);
    expect(diffPermissions(role(['reports.review', unknown]).permissions, draft.permissions)).toEqual({
      added: [],
      removed: [],
    });
  });

  test('survives a rebase', () => {
    const draft: RoleDraft = { ...orig, permissions: ['reports.review'] };
    const current = role(['reports.review', 'links.manage', unknown], 2);
    expect(rebaseDraft(role(['reports.review', 'links.manage']), draft, current).permissions).toEqual([
      'reports.review',
      unknown,
    ]);
  });
});

test('a draft is dirty when a permission, the name or the description changed', () => {
  const original = role(['reports.review']);
  expect(isDraftDirty(original, draftOf(original))).toBe(false);
  expect(isDraftDirty(original, { ...draftOf(original), permissions: [] })).toBe(true);
  expect(isDraftDirty(original, { ...draftOf(original), name: 'Moderação de conteúdo' })).toBe(true);
  expect(isDraftDirty(original, { ...draftOf(original), description: 'Outra.' })).toBe(true);
});

test('countChanges counts each permission in or out, and the name and description', () => {
  const original = role(['reports.review', 'links.manage']);
  const draft: RoleDraft = { name: 'Moderação 2', description: original.description, permissions: ['account.ban'] };
  expect(countChanges(original, draft)).toBe(4);
});
