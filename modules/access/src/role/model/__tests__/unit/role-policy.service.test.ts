import { PLATFORM_PERMISSIONS } from '@literaclubs/shared';
import { RolePolicy } from '../..';

describe('RolePolicy', () => {
  test('locks and availability per role', () => {
    expect(RolePolicy.lockedPermissions('super_admin')).toEqual(['roles.manage']);
    expect(RolePolicy.lockedPermissions('moderator')).toEqual([]);
    expect(RolePolicy.unavailablePermissions('super_admin')).toEqual([]);
    expect(RolePolicy.unavailablePermissions('moderator')).toEqual(['roles.manage']);
    expect(RolePolicy.unavailablePermissions(null)).toEqual(['roles.manage']);
    expect(RolePolicy.unavailablePermissions('user')).toEqual([...PLATFORM_PERMISSIONS]);
    expect([RolePolicy.isAssignable('user'), RolePolicy.isAssignable(null)]).toEqual([false, true]);
  });

  test('validatePermissions normalizes to catalog order', () => {
    expect(RolePolicy.validatePermissions(null, ['links.manage', 'reports.review']).instance).toEqual([
      'reports.review',
      'links.manage',
    ]);
  });

  describe('removalLockOf: why a holder cannot lose a role', () => {
    const ME = '0000000A-0000-4000-8000-000000000001';
    const OTHER = '00000000-0000-4000-8000-000000000002';
    const lock = (key: Parameters<typeof RolePolicy.removalLockOf>[0]['key'], holderId: string, holderCount?: number) =>
      RolePolicy.removalLockOf({ key, holderId, actorId: ME, holderCount });

    test('nobody removes their own locked role, whatever the count (the actor id in any case)', () => {
      expect(lock('super_admin', ME.toLowerCase(), 3)).toBe('CANNOT_REMOVE_OWN_SUPER_ADMIN');
      expect(lock('super_admin', ME.toLowerCase())).toBe('CANNOT_REMOVE_OWN_SUPER_ADMIN');
    });

    test('a locked role keeps its last holder', () => {
      expect(lock('super_admin', OTHER, 1)).toBe('LAST_SUPER_ADMIN');
      expect(lock('super_admin', OTHER, 2)).toBeNull();
    });

    test('the last holder is told so even when it is the actor: nobody else could remove it either', () => {
      expect(lock('super_admin', ME.toLowerCase(), 1)).toBe('LAST_SUPER_ADMIN');
    });

    test('without a count only the own-role rule is checked', () => {
      expect(lock('super_admin', OTHER)).toBeNull();
    });

    test('a role without a lock never blocks a removal', () => {
      expect(lock('moderator', ME.toLowerCase(), 1)).toBeNull();
      expect(lock(null, OTHER, 1)).toBeNull();
    });
  });
});
