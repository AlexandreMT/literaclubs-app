import { describe, expect, test } from 'vitest';
import type { RoleDetailDTO } from '@literaclubs/access';
import { PLATFORM_PERMISSIONS, type PlatformPermission } from '@literaclubs/shared';
import { assignmentEffect, permissionsOfRoles, removalEffect } from '../../data/team.util';
import { curadoria, MODERATOR_KEYS, moderator, opsAdmin, superAdmin, userRole } from '../mock/team.mock';

describe('permissionsOfRoles', () => {
  test('joins the roles without repeating a permission, in catalog order', () => {
    expect(permissionsOfRoles([curadoria, moderator])).toEqual([...MODERATOR_KEYS, ...curadoria.permissions]);
    expect(permissionsOfRoles([moderator, opsAdmin])).toHaveLength(12);
  });

  test('leaves out a key this build does not know yet', () => {
    const future: RoleDetailDTO = { ...moderator, permissions: ['reports.review', 'future.key' as PlatformPermission] };
    expect(permissionsOfRoles([future])).toEqual(['reports.review']);
  });
});

describe('assignmentEffect', () => {
  test('P2: Moderação plus Curadoria gives Paulo 9 permissions, none personal', () =>
    expect(assignmentEffect([], [moderator, curadoria])).toMatchObject({
      permissionCount: 9,
      sensitiveCount: 0,
      opensPanelBefore: false,
      opensPanelAfter: true,
    }));

  test('Operações brings three guarded permissions Paulo does not have', () =>
    expect(assignmentEffect([], [opsAdmin]).newGuarded).toEqual([
      'account.view_personal',
      'data_requests.handle',
      'audit.view',
    ]));

  test('counts the permissions the person already has and names only the new guarded ones', () => {
    const effect = assignmentEffect([opsAdmin], [superAdmin]);
    expect(effect).toMatchObject({
      permissionCount: PLATFORM_PERMISSIONS.length,
      sensitiveCount: 3,
      opensPanelBefore: true,
      opensPanelAfter: true,
    });
    expect(effect.newGuarded).toEqual(['roles.manage']);
  });

  test('a role without permissions does not open the panel', () =>
    expect(assignmentEffect([], [userRole])).toMatchObject({ permissionCount: 0, opensPanelAfter: false }));
});

describe('removalEffect', () => {
  test('Joana loses the six and stops opening the panel', () =>
    expect(removalEffect([moderator], moderator)).toEqual({ lost: [...MODERATOR_KEYS], opensPanelAfter: false }));

  test('Caio loses nothing when Operações covers Moderação', () =>
    expect(removalEffect([moderator, opsAdmin], moderator).lost).toEqual([]));

  test('Luiza keeps opening the panel through Moderação when Curadoria goes', () =>
    expect(removalEffect([curadoria, moderator], curadoria)).toEqual({
      lost: ['catalog.review', 'catalog.edit', 'genres.manage'],
      opensPanelAfter: true,
    }));
});
