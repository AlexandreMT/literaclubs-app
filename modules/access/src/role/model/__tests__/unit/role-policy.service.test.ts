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
});
