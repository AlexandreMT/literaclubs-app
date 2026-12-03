import { PERMISSION_CATALOG, PLATFORM_PERMISSIONS, CLUB_PERMISSIONS } from '../../permission.constant';
import { isPlatformPermission, opensPanel, sortByCatalog } from '../../permission-catalog.service';

describe('permission catalog', () => {
  test('declares 16 platform and 11 club permissions with unique keys', () => {
    expect(PLATFORM_PERMISSIONS).toHaveLength(16);
    expect(CLUB_PERMISSIONS).toHaveLength(11);
    expect(new Set(PERMISSION_CATALOG.map((p) => p.key)).size).toBe(27);
  });

  test('flags the sensitive and critical keys', () => {
    const flagged = PERMISSION_CATALOG.filter((p) => p.flag).map((p) => [p.key, p.flag]);
    expect(flagged).toEqual([
      ['account.view_personal', 'sensitive'],
      ['data_requests.handle', 'sensitive'],
      ['audit.view', 'sensitive'],
      ['roles.manage', 'critical'],
    ]);
  });

  test('starts six delegable club permissions active for moderators', () => {
    const on = PERMISSION_CATALOG.filter((p) => p.moderatorDefault === true).map((p) => p.key);
    expect(on).toEqual([
      'club.members.approve',
      'club.members.invite',
      'club.content.moderate',
      'club.meetings.manage',
      'club.readings.manage',
      'club.announcements.post',
    ]);
  });

  test('keeps owner-only club permissions without a moderator default', () => {
    const ownerOnly = PERMISSION_CATALOG.filter((p) => p.category === 'owner_only');
    expect(ownerOnly.map((p) => [p.key, p.moderatorDefault])).toEqual([
      ['club.moderators.manage', null],
      ['club.transfer', null],
      ['club.delete', null],
    ]);
  });

  test.each<[unknown, boolean]>([
    ['roles.manage', true],
    ['club.delete', false],
    ['ROLES.MANAGE', false],
    [42, false],
  ])('isPlatformPermission(%p) is %p', (value, expected) => {
    expect(isPlatformPermission(value)).toBe(expected);
  });

  test('opensPanel needs at least one platform permission', () => {
    expect(opensPanel([])).toBe(false);
    expect(opensPanel(['metrics.view'])).toBe(true);
  });

  test('sortByCatalog removes repeats and keeps catalog order', () => {
    expect(sortByCatalog(['roles.manage', 'reports.review', 'reports.review'])).toEqual([
      'reports.review',
      'roles.manage',
    ]);
  });
});
