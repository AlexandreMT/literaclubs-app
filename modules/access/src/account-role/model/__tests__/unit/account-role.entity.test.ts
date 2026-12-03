import { AccountRole } from '../..';

const ID = '00000000-0000-4000-8000-000000000020';
const ACCOUNT = '00000000-0000-4000-8000-000000000001';
const ROLE = '00000000-0000-4000-8000-000000000010';
const now = new Date('2026-12-03T10:00:00.000Z');

describe('AccountRole', () => {
  test('holds the assignment it was created with', () => {
    const assignment = AccountRole.create({
      id: ID,
      accountId: ACCOUNT,
      roleId: ROLE,
      assignedAt: now,
      assignedBy: null,
    });
    expect([assignment.accountId, assignment.roleId, assignment.assignedAt, assignment.assignedBy]).toEqual([
      ACCOUNT,
      ROLE,
      now,
      null,
    ]);
  });

  test('refuses an invalid account id', () =>
    expect(
      AccountRole.tryCreate({ id: ID, accountId: 'x', roleId: ROLE, assignedAt: now, assignedBy: null }).isFailure,
    ).toBe(true));

  test('refuses an invalid role id', () =>
    expect(
      AccountRole.tryCreate({ id: ID, accountId: ACCOUNT, roleId: 'x', assignedAt: now, assignedBy: null }).isFailure,
    ).toBe(true));

  test('refuses an invalid assigner id', () =>
    expect(
      AccountRole.tryCreate({ id: ID, accountId: ACCOUNT, roleId: ROLE, assignedAt: now, assignedBy: 'x' }).isFailure,
    ).toBe(true));
});
