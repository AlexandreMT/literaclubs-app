import { AssignRoles, type AssignRolesInput } from '../../assign-roles.use-case';
import {
  buildAccessScenario,
  CURATION_ROLE,
  HELENA,
  JOANA,
  MODERATOR_ROLE,
  NOW,
  OPS_ADMIN_ROLE,
  PAULO,
  TOMAS,
  type AccessScenario,
} from '../mock/access-scenario.mock';

const CURADORIA = CURATION_ROLE;
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000999';

describe('AssignRoles', () => {
  let world: AccessScenario;
  let assign: AssignRoles;
  const base: Omit<AssignRolesInput, 'accountId' | 'roleRefs'> = { actorId: HELENA, now: NOW };

  beforeEach(() => {
    world = buildAccessScenario();
    assign = new AssignRoles(world.roles, world.accountRoles, world.changes, world.directory, world.transactions);
  });

  const rolesOf = (accountId: string) => world.accountRoles.of(accountId).map((assignment) => assignment.roleId);
  const nothingWritten = () => {
    expect(rolesOf(PAULO)).toEqual([]);
    expect(world.changes.items).toEqual([]);
  };

  test('P2: Paulo gets Moderação and Curadoria, 9 permissions, none personal, and opens the panel', async () => {
    const out = (
      await assign.execute({ ...base, accountId: PAULO, roleRefs: ['moderator', CURADORIA], confirmed: false })
    ).instance;
    expect(out).toEqual({ accountId: PAULO, permissionCount: 9, sensitivePermissionCount: 0, opensPanel: true });
    expect(rolesOf(PAULO).sort()).toEqual([MODERATOR_ROLE, CURADORIA].sort());
  });

  test('records who assigned each role and when, and logs one role.assigned per role with the reason', async () => {
    await assign.execute({
      ...base,
      accountId: PAULO,
      roleRefs: ['moderator', CURADORIA],
      reason: 'Entrou na equipe.',
    });
    expect(world.accountRoles.of(PAULO).map((a) => [a.roleId, a.assignedBy, a.assignedAt])).toEqual([
      [MODERATOR_ROLE, HELENA, NOW],
      [CURADORIA, HELENA, NOW],
    ]);
    expect(world.changes.items.map((c) => [c.action, c.actorId, c.targetId, c.reason, c.changes])).toEqual([
      [
        'role.assigned',
        HELENA,
        PAULO,
        'Entrou na equipe.',
        {
          before: null,
          after: { role: { ref: 'moderator', id: MODERATOR_ROLE, key: 'moderator', name: 'Moderação' } },
        },
      ],
      [
        'role.assigned',
        HELENA,
        PAULO,
        'Entrou na equipe.',
        { before: null, after: { role: { ref: CURADORIA, id: CURADORIA, key: null, name: 'Curadoria de catálogo' } } },
      ],
    ]);
  });

  test('Operações brings personal data, so it needs confirmation', async () => {
    expect(
      (await assign.execute({ ...base, accountId: PAULO, roleRefs: ['ops_admin'], confirmed: false })).errors,
    ).toContain('CONFIRMATION_REQUIRED');
    nothingWritten();
    expect(
      (await assign.execute({ ...base, accountId: PAULO, roleRefs: ['ops_admin'], confirmed: true })).instance
        .sensitivePermissionCount,
    ).toBe(3);
  });

  test.each<[unknown]>([[undefined], ['true'], [1]])('confirmed=%p is not a confirmation', async (confirmed) => {
    expect((await assign.execute({ ...base, accountId: PAULO, roleRefs: ['ops_admin'], confirmed })).errors).toEqual([
      'CONFIRMATION_REQUIRED',
    ]);
    nothingWritten();
  });

  test('guarded permissions the person already has through another role need no confirmation', async () => {
    // Helena is Super admin, so Operações brings her nothing new.
    const out = await assign.execute({ ...base, accountId: HELENA, roleRefs: ['ops_admin'], confirmed: false });
    expect(out.errors).toBeUndefined();
    expect(rolesOf(HELENA)).toContain(OPS_ADMIN_ROLE);
  });

  test.each<[unknown, string]>([
    [[], 'ROLES_REQUIRED'],
    ['moderator', 'ROLES_REQUIRED'],
    [null, 'ROLES_REQUIRED'],
    [undefined, 'ROLES_REQUIRED'],
    [[1], 'ROLES_REQUIRED'],
    [['moderator', 1], 'ROLES_REQUIRED'],
    [{ 0: 'moderator' }, 'ROLES_REQUIRED'],
    [['user'], 'USER_ROLE_LOCKED'],
    [['moderator', 'user'], 'USER_ROLE_LOCKED'],
    [['nope'], 'ROLE_NOT_FOUND'],
    [['moderator', 'nope'], 'ROLE_NOT_FOUND'],
  ])('roleRefs %p fails with %s and writes nothing', async (roleRefs, code) => {
    expect((await assign.execute({ ...base, accountId: PAULO, roleRefs, confirmed: true })).errors).toEqual([code]);
    nothingWritten();
  });

  test.each([[UNKNOWN_ID], ['paulo'], ['']])('the account %p fails with ACCOUNT_NOT_FOUND', async (accountId) =>
    expect((await assign.execute({ ...base, accountId, roleRefs: ['moderator'], confirmed: true })).errors).toEqual([
      'ACCOUNT_NOT_FOUND',
    ]),
  );

  test('an account id in capitals is the same account, roles she holds included', async () => {
    const ana = 'abcdef00-0000-4000-8000-00000000000a';
    world.directory.add({
      id: ana,
      name: 'Ana',
      email: 'ana@exemplo.com',
      createdAt: NOW.toISOString(),
      locale: 'pt-BR',
    });
    await assign.execute({ ...base, accountId: ana, roleRefs: ['moderator'] });
    const out = await assign.execute({ ...base, accountId: ana.toUpperCase(), roleRefs: ['moderator', CURADORIA] });
    expect(out.instance).toEqual({ accountId: ana, permissionCount: 9, sensitivePermissionCount: 0, opensPanel: true });
    expect(rolesOf(ana)).toEqual([MODERATOR_ROLE, CURADORIA]);
    expect(world.changes.items.map((c) => c.targetId)).toEqual([ana, ana]);
  });

  test('a role already held is skipped, and the system actor is recorded as null', async () => {
    await assign.execute({
      ...base,
      actorId: null,
      accountId: JOANA,
      roleRefs: ['moderator', CURADORIA],
      confirmed: true,
    });
    expect(world.accountRoles.of(JOANA).length).toBe(2);
    expect(world.accountRoles.of(JOANA).find((a) => a.roleId === CURADORIA)?.assignedBy).toBeNull();
    expect(world.changes.items.map((c) => [c.action, c.actorId])).toEqual([['role.assigned', null]]);
  });

  test('roles the person already has all: nothing is written, and the answer counts what she has', async () => {
    const out = await assign.execute({ ...base, accountId: JOANA, roleRefs: ['moderator'] });
    expect(out.instance).toEqual({
      accountId: JOANA,
      permissionCount: 6,
      sensitivePermissionCount: 0,
      opensPanel: true,
    });
    expect(world.changes.items).toEqual([]);
  });

  test('the same role named twice, by key and by id, is assigned once', async () => {
    const out = await assign.execute({
      ...base,
      accountId: PAULO,
      roleRefs: ['moderator', 'moderator', MODERATOR_ROLE],
    });
    expect(out.errors).toBeUndefined();
    expect(rolesOf(PAULO)).toEqual([MODERATOR_ROLE]);
    expect(world.changes.items).toHaveLength(1);
  });

  test('a reason too long fails before anything is written', async () => {
    expect(
      (await assign.execute({ ...base, accountId: PAULO, roleRefs: ['moderator', CURADORIA], reason: 'x'.repeat(501) }))
        .errors,
    ).toContain('ACCESS_CHANGE_REASON_TOO_LONG');
    nothingWritten();
  });

  test('a concurrent assign of the same role that lands first counts as already held, logged once', async () => {
    world.accountRoles.interleaveAfterNextFindAll(() =>
      assign.execute({ ...base, actorId: TOMAS, accountId: PAULO, roleRefs: ['moderator'] }),
    );
    const out = await assign.execute({ ...base, accountId: PAULO, roleRefs: ['moderator', CURADORIA] });
    expect(out.errors).toBeUndefined();
    expect(out.instance).toEqual({
      accountId: PAULO,
      permissionCount: 9,
      sensitivePermissionCount: 0,
      opensPanel: true,
    });
    expect(world.accountRoles.of(PAULO).map((a) => [a.roleId, a.assignedBy])).toEqual([
      [MODERATOR_ROLE, TOMAS],
      [CURADORIA, HELENA],
    ]);
    expect(world.changes.items.map((c) => [c.action, c.actorId, c.targetId])).toEqual([
      ['role.assigned', TOMAS, PAULO],
      ['role.assigned', HELENA, PAULO],
    ]);
  });

  test('a failure after the first write rolls every assignment back', async () => {
    world.changes.failNextAppend();
    expect((await assign.execute({ ...base, accountId: PAULO, roleRefs: ['moderator', CURADORIA] })).errors).toEqual([
      'APPEND_FAILED',
    ]);
    nothingWritten();
  });
});
