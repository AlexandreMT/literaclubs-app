import { CLUB_PERMISSIONS } from '../../permission.constant';
import { clubPermissionsOf } from '../../club-permission.service';

describe('clubPermissionsOf', () => {
  test('owner has every club permission', () => {
    expect(clubPermissionsOf('owner', [])).toEqual([...CLUB_PERMISSIONS]);
  });

  test('moderator keeps only delegable grants, even if an owner-only one was stored', () => {
    expect(clubPermissionsOf('moderator', ['club.delete', 'club.members.approve'])).toEqual(['club.members.approve']);
  });

  test('member has none', () => {
    expect(clubPermissionsOf('member', [...CLUB_PERMISSIONS])).toEqual([]);
  });
});
