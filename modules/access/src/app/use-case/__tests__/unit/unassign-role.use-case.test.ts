import { AccountRole } from '../../../../account-role';
import { UnassignRole, type UnassignRoleInput } from '../../unassign-role.use-case';
import {
  buildAccessScenario,
  CAIO,
  HELENA,
  JOANA,
  MODERATOR_ROLE,
  NOW,
  OPS_ADMIN_ROLE,
  PAULO,
  SUPER_ADMIN_ROLE,
  TOMAS,
  type AccessScenario,
} from '../mock/access-scenario.mock';

const MODERATION_PERMISSIONS = [
  'reports.review',
  'content.hide',
  'account.warn',
  'account.suspend',
  'club.suspend',
  'links.manage',
];

describe('UnassignRole', () => {
  let world: AccessScenario;
  let unassign: UnassignRole;
  const base: Omit<UnassignRoleInput, 'accountId' | 'roleRef'> = { actorId: HELENA, now: NOW };

  beforeEach(() => {
    world = buildAccessScenario();
    unassign = new UnassignRole(world.roles, world.accountRoles, world.changes, world.transactions);
  });

  const rolesOf = (accountId: string) => world.accountRoles.of(accountId).map((assignment) => assignment.roleId);

  test('Joana loses the six moderation permissions and stops opening the panel', async () => {
    const out = (await unassign.execute({ ...base, accountId: JOANA, roleRef: 'moderator', confirmed: false }))
      .instance;
    expect([out.lostPermissions.length, out.opensPanel]).toEqual([6, false]);
    expect(out).toEqual({ accountId: JOANA, lostPermissions: MODERATION_PERMISSIONS, opensPanel: false });
    expect(rolesOf(JOANA)).toEqual([]);
  });

  test('logs role.unassigned on the person, with the role and the reason', async () => {
    await unassign.execute({ ...base, accountId: JOANA, roleRef: 'moderator', reason: 'Saiu da equipe.' });
    expect(world.changes.items.map((c) => [c.action, c.actorId, c.targetId, c.reason, c.changes])).toEqual([
      [
        'role.unassigned',
        HELENA,
        JOANA,
        'Saiu da equipe.',
        {
          before: { role: { ref: 'moderator', id: MODERATOR_ROLE, key: 'moderator', name: 'Moderação' } },
          after: null,
        },
      ],
    ]);
  });

  test('what another role still gives is not lost', async () => {
    const out = (await unassign.execute({ ...base, accountId: CAIO, roleRef: 'moderator' })).instance;
    expect(out).toEqual({ accountId: CAIO, lostPermissions: [], opensPanel: true });
    expect(rolesOf(CAIO)).toEqual([OPS_ADMIN_ROLE]);
  });

  test('nobody removes their own super admin', async () =>
    expect(
      (await unassign.execute({ ...base, actorId: HELENA, accountId: HELENA, roleRef: 'super_admin', confirmed: true }))
        .errors,
    ).toContain('CANNOT_REMOVE_OWN_SUPER_ADMIN'));

  test('nobody removes their own super admin by writing their id in capitals', async () => {
    const ana = 'abcdef00-0000-4000-8000-00000000000a';
    const held = { id: 'abcdef00-0000-4000-8000-0000000002aa', accountId: ana, roleId: SUPER_ADMIN_ROLE };
    await world.accountRoles.createUnlessHeld(AccountRole.create({ ...held, assignedAt: NOW, assignedBy: null }));
    const input = { ...base, actorId: ana, accountId: ana.toUpperCase(), roleRef: SUPER_ADMIN_ROLE };
    expect((await unassign.execute({ ...input, confirmed: true })).errors).toEqual(['CANNOT_REMOVE_OWN_SUPER_ADMIN']);
    expect(rolesOf(ana)).toEqual([SUPER_ADMIN_ROLE]);
  });

  test('anyone may drop a role of their own that has no lock', async () => {
    const out = await unassign.execute({
      ...base,
      actorId: TOMAS,
      accountId: TOMAS,
      roleRef: 'ops_admin',
      confirmed: true,
    });
    expect(out.errors).toBeUndefined();
  });

  test('the last super admin stays', async () => {
    await world.accountRoles.delete(TOMAS, SUPER_ADMIN_ROLE);
    expect(
      (await unassign.execute({ ...base, actorId: TOMAS, accountId: HELENA, roleRef: 'super_admin', confirmed: true }))
        .errors,
    ).toContain('LAST_SUPER_ADMIN');
    expect(world.accountRoles.of(HELENA).map((a) => a.roleId)).toContain(SUPER_ADMIN_ROLE);
    expect(world.changes.items).toEqual([]);
  });

  test('removing another super admin loses roles.manage, so it needs confirmation', async () => {
    expect(
      (await unassign.execute({ ...base, actorId: HELENA, accountId: TOMAS, roleRef: 'super_admin', confirmed: false }))
        .errors,
    ).toContain('CONFIRMATION_REQUIRED');
    expect(rolesOf(TOMAS)).toContain(SUPER_ADMIN_ROLE);
  });

  test.each<[unknown]>([[undefined], ['true'], [1]])('confirmed=%p is not a confirmation', async (confirmed) => {
    expect((await unassign.execute({ ...base, accountId: TOMAS, roleRef: 'super_admin', confirmed })).errors).toEqual([
      'CONFIRMATION_REQUIRED',
    ]);
    expect(world.changes.items).toEqual([]);
  });

  test('with confirmation, another super admin is removed while one stays', async () => {
    const out = (await unassign.execute({ ...base, accountId: TOMAS, roleRef: 'super_admin', confirmed: true }))
      .instance;
    expect(out.lostPermissions).toContain('roles.manage');
    expect(rolesOf(TOMAS)).toEqual([OPS_ADMIN_ROLE]);
  });

  test('a role the person does not have fails with ASSIGNMENT_NOT_FOUND', async () =>
    expect(
      (await unassign.execute({ ...base, accountId: PAULO, roleRef: 'moderator', confirmed: true })).errors,
    ).toContain('ASSIGNMENT_NOT_FOUND'));

  test.each([
    ['user', 'USER_ROLE_LOCKED'],
    ['nope', 'ROLE_NOT_FOUND'],
  ])('roleRef %p fails with %s', async (roleRef, code) =>
    expect((await unassign.execute({ ...base, accountId: JOANA, roleRef, confirmed: true })).errors).toEqual([code]),
  );

  test('an account id that is not an id fails with ASSIGNMENT_NOT_FOUND', async () =>
    expect((await unassign.execute({ ...base, accountId: 'joana', roleRef: 'moderator' })).errors).toEqual([
      'ASSIGNMENT_NOT_FOUND',
    ]));

  test('a failure after the first write rolls the removal back', async () => {
    world.changes.failNextAppend();
    expect((await unassign.execute({ ...base, accountId: JOANA, roleRef: 'moderator' })).errors).toEqual([
      'APPEND_FAILED',
    ]);
    expect(rolesOf(JOANA)).toEqual([MODERATOR_ROLE]);
    expect(world.changes.items).toEqual([]);
  });

  describe('counts the holders under the role lock, after whatever committed before it', () => {
    // The interleaved operation stands for a transaction that held the lock first and committed. The fake restores
    // its own snapshot on rollback, so these tests assert on the answers.
    test('two super admins removing each other: the second one finds the last super admin', async () => {
      const removeHelena = () =>
        unassign.execute({ ...base, actorId: TOMAS, accountId: HELENA, roleRef: 'super_admin', confirmed: true });
      let first: Awaited<ReturnType<typeof removeHelena>> | undefined;
      world.accountRoles.interleaveAtNextLockRole(async () => {
        first = await removeHelena();
      });
      const second = await unassign.execute({
        ...base,
        actorId: HELENA,
        accountId: TOMAS,
        roleRef: 'super_admin',
        confirmed: true,
      });
      expect(first?.errors).toBeUndefined();
      expect(second.errors).toEqual(['LAST_SUPER_ADMIN']);
      expect(world.accountRoles.lockedRoleIds).toEqual([SUPER_ADMIN_ROLE, SUPER_ADMIN_ROLE]);
    });

    test('a removal that lost the race to the same removal finds no assignment', async () => {
      const removeJoana = () => unassign.execute({ ...base, accountId: JOANA, roleRef: 'moderator' });
      world.accountRoles.interleaveAtNextLockRole(removeJoana);
      expect((await removeJoana()).errors).toEqual(['ASSIGNMENT_NOT_FOUND']);
    });
  });
});
