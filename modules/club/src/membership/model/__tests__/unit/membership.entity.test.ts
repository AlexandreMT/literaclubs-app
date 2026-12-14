import { Id } from '@literaclubs/shared';
import { ClubErrors, Membership, MembershipProps, MembershipStatus } from '../../../../index';

const NOW = new Date('2026-12-14T12:00:00.000Z');
const CLUB = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const ACCOUNT = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function props(overrides: Partial<MembershipProps> = {}): MembershipProps {
  return {
    id: Id.createUUID(),
    clubId: CLUB,
    accountId: ACCOUNT,
    role: 'owner',
    status: MembershipStatus.Active,
    permissions: [],
    periods: [{ id: Id.createUUID(), joinedAt: NOW, leftAt: null, exitReason: null }],
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

describe('Membership.startOwnership', () => {
  test('starts an active owner membership with one open period at now', () => {
    const result = Membership.startOwnership({ clubId: CLUB, accountId: ACCOUNT, now: NOW });
    expect(result.errors).toBeUndefined();
    expect(result.instance.props).toMatchObject({
      clubId: CLUB,
      accountId: ACCOUNT,
      role: 'owner',
      status: MembershipStatus.Active,
      permissions: [],
    });
    expect(result.instance.props.periods).toHaveLength(1);
    expect(result.instance.props.periods[0]).toMatchObject({ joinedAt: NOW, leftAt: null, exitReason: null });
  });

  test('fails with an invalid club id', () => {
    expect(Membership.startOwnership({ clubId: 'nope', accountId: ACCOUNT, now: NOW }).isFailure).toBe(true);
  });
});

describe('Membership.effectivePermissions', () => {
  test('the owner holds every permission, including club.settings.edit', () => {
    const membership = Membership.startOwnership({ clubId: CLUB, accountId: ACCOUNT, now: NOW }).instance;
    expect(membership.effectivePermissions()).toContain('club.settings.edit');
  });

  test('a plain member holds none', () => {
    const membership = Membership.tryCreate(props({ role: 'member' })).instance;
    expect(membership.effectivePermissions()).toEqual([]);
  });
});

describe('Membership.tryCreate', () => {
  test('rejects an owner holding explicit permissions', () => {
    const result = Membership.tryCreate(props({ permissions: ['club.settings.edit'] }));
    expect(result.errors).toContain(ClubErrors.MEMBERSHIP_INVALID);
  });

  test('rejects an unknown role', () => {
    const result = Membership.tryCreate(props({ role: 'admin' as never }));
    expect(result.errors).toContain(ClubErrors.MEMBERSHIP_INVALID);
  });

  test('rejects an unknown status', () => {
    const result = Membership.tryCreate(props({ status: 'gone' as never }));
    expect(result.errors).toContain(ClubErrors.MEMBERSHIP_INVALID);
  });

  test('rejects a membership with no period', () => {
    const result = Membership.tryCreate(props({ periods: [] }));
    expect(result.errors).toContain(ClubErrors.MEMBERSHIP_INVALID);
  });

  test('rejects a period that ends before it starts', () => {
    const result = Membership.tryCreate(
      props({
        periods: [{ id: Id.createUUID(), joinedAt: NOW, leftAt: new Date(NOW.getTime() - 1), exitReason: null }],
      }),
    );
    expect(result.errors).toContain(ClubErrors.MEMBERSHIP_INVALID);
  });
});
