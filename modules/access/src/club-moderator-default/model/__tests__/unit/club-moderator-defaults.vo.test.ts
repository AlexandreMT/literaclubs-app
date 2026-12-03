import { ClubModeratorDefaults } from '../..';

describe('ClubModeratorDefaults', () => {
  test('catalog defaults enable six delegable permissions', () =>
    expect(ClubModeratorDefaults.fromCatalog().enabled()).toHaveLength(6));

  test('entries cover every delegable permission in catalog order', () => {
    const entries = ClubModeratorDefaults.fromCatalog().entries();
    expect(entries).toHaveLength(8);
    expect(entries.filter((entry) => entry.enabled)).toHaveLength(6);
    expect(entries.map((entry) => entry.permission).slice(-2)).toEqual(['club.members.remove', 'club.settings.edit']);
  });

  test('tryCreate demands a boolean for every delegable permission', () =>
    expect(ClubModeratorDefaults.tryCreate({ 'club.members.remove': true }).errors).toContain(
      'CLUB_MODERATOR_DEFAULT_INVALID',
    ));

  test.each<[unknown, string]>([
    [{ 'club.delete': true }, 'PERMISSION_NOT_DELEGABLE'],
    [{ 'reports.review': true }, 'PERMISSION_UNKNOWN'],
    [{ 'club.members.remove': 'yes' }, 'CLUB_MODERATOR_DEFAULT_INVALID'],
    [null, 'CLUB_MODERATOR_DEFAULT_INVALID'],
    [['club.members.remove'], 'CLUB_MODERATOR_DEFAULT_INVALID'],
  ])('with(%p) fails with %s', (changes, code) =>
    expect(ClubModeratorDefaults.fromCatalog().with(changes).errors).toContain(code),
  );

  test('with merges a partial change', () => {
    const next = ClubModeratorDefaults.fromCatalog().with({ 'club.members.remove': true }).instance;
    expect(next.enabled()).toContain('club.members.remove');
    expect(next.enabled()).toHaveLength(7);
  });

  test('with does not change the original', () => {
    const original = ClubModeratorDefaults.fromCatalog();
    original.with({ 'club.members.remove': true });
    expect(original.enabled()).not.toContain('club.members.remove');
  });
});
