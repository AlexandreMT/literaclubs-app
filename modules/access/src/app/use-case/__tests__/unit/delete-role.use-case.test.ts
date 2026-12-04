import { AssignRoles } from '../../assign-roles.use-case';
import { DeleteRole } from '../../delete-role.use-case';
import { ReviseRole } from '../../revise-role.use-case';
import {
  buildAccessScenario,
  CURATION_ROLE,
  HELENA,
  LUIZA,
  MODERATOR_ROLE,
  NOW,
  PAULO,
  type AccessScenario,
} from '../mock/access-scenario.mock';

const CURADORIA = CURATION_ROLE;
const CURATION_PERMISSIONS = ['catalog.review', 'catalog.edit', 'genres.manage'];

describe('DeleteRole', () => {
  let world: AccessScenario;
  let deleteRole: DeleteRole;

  beforeEach(() => {
    world = buildAccessScenario();
    deleteRole = new DeleteRole(world.roles, world.accountRoles, world.changes, world.transactions);
  });

  async function givePersonalDataTo(roleId: string): Promise<void> {
    const role = (await world.roles.findByRef(roleId)).instance!;
    const draft = {
      name: role.name,
      description: role.description,
      permissions: [...role.permissions, 'account.view_personal'],
    };
    world.roles.items.set(role.id, role.revise(draft, HELENA, NOW).instance);
  }

  const rolesOfLuiza = () =>
    [...world.accountRoles.items.values()].filter((a) => a.accountId === LUIZA).map((a) => a.roleId);

  test('a system role is not deletable', async () =>
    expect(
      (await deleteRole.execute({ roleRef: 'moderator', actorId: HELENA, confirmed: true, now: NOW })).errors,
    ).toContain('SYSTEM_ROLE_NOT_DELETABLE'));

  test('an unknown role fails with ROLE_NOT_FOUND', async () =>
    expect((await deleteRole.execute({ roleRef: 'nope', actorId: HELENA, confirmed: true, now: NOW })).errors).toEqual([
      'ROLE_NOT_FOUND',
    ]));

  test('deleting a team role that gives personal data needs confirmation; then removes holders', async () => {
    await givePersonalDataTo(CURADORIA);
    expect(
      (await deleteRole.execute({ roleRef: CURADORIA, actorId: HELENA, confirmed: false, now: NOW })).errors,
    ).toContain('CONFIRMATION_REQUIRED');
    const out = (await deleteRole.execute({ roleRef: CURADORIA, actorId: HELENA, confirmed: true, now: NOW })).instance;
    expect(out.affected.map((a) => a.accountId)).toEqual([LUIZA]);
    expect((await world.roles.findByRef(CURADORIA)).instance).toBeNull();
  });

  test.each<[unknown]>([[undefined], ['true'], [1]])(
    'confirmed=%p does not delete a guarded role',
    async (confirmed) => {
      await givePersonalDataTo(CURADORIA);
      expect((await deleteRole.execute({ roleRef: CURADORIA, actorId: HELENA, confirmed, now: NOW })).errors).toEqual([
        'CONFIRMATION_REQUIRED',
      ]);
      expect((await world.roles.findByRef(CURADORIA)).instance).not.toBeNull();
      expect(rolesOfLuiza()).toContain(CURADORIA);
    },
  );

  test('a role without guarded permissions goes without confirmation, and holders keep their other roles', async () => {
    const out = (await deleteRole.execute({ roleRef: CURADORIA, actorId: HELENA, now: NOW })).instance;
    expect(out.affected).toEqual([{ accountId: LUIZA, losses: CURATION_PERMISSIONS }]);
    expect(rolesOfLuiza()).toEqual([MODERATOR_ROLE]);
    expect(world.roles.items.get(CURADORIA)?.deletedAt).toEqual(NOW);
  });

  test('a guarded role nobody holds goes without confirmation: nobody loses anything', async () => {
    await givePersonalDataTo(CURADORIA);
    await world.accountRoles.delete(LUIZA, CURADORIA);
    const out = await deleteRole.execute({ roleRef: CURADORIA, actorId: HELENA, now: NOW });
    expect(out.instance).toEqual({ affected: [] });
  });

  test('logs the role and its holders, with the reason', async () => {
    await deleteRole.execute({ roleRef: CURADORIA, actorId: HELENA, reason: 'Curadoria virou Operações.', now: NOW });
    expect(world.changes.items).toHaveLength(1);
    expect(world.changes.items[0]).toMatchObject({
      action: 'role.deleted',
      actorId: HELENA,
      targetId: CURADORIA,
      reason: 'Curadoria virou Operações.',
      changes: {
        before: {
          name: 'Curadoria de catálogo',
          description: 'Mantém as obras e os gêneros do catálogo.',
          permissions: CURATION_PERMISSIONS,
          version: 1,
          holders: [LUIZA],
        },
        after: null,
      },
    });
  });

  test('a failure after the first write rolls everything back', async () => {
    world.changes.failNextAppend();
    expect((await deleteRole.execute({ roleRef: CURADORIA, actorId: HELENA, now: NOW })).errors).toEqual([
      'APPEND_FAILED',
    ]);
    expect((await world.roles.findByRef(CURADORIA)).instance?.deletedAt).toBeNull();
    expect(rolesOfLuiza()).toContain(CURADORIA);
    expect(world.changes.items).toEqual([]);
  });

  test('a role changed by someone else meanwhile is a conflict and nothing is removed', async () => {
    world.roles.bumpOnNextUpdate(CURADORIA);
    expect((await deleteRole.execute({ roleRef: CURADORIA, actorId: HELENA, now: NOW })).errors).toEqual([
      'ROLE_VERSION_CONFLICT',
    ]);
    expect(rolesOfLuiza()).toContain(CURADORIA);
    expect(world.changes.items).toEqual([]);
  });
  describe('against a change that lands between load and save', () => {
    const deleteCuration = () => deleteRole.execute({ roleRef: CURADORIA, actorId: HELENA, now: NOW });

    test('a revise read before the delete cannot bring the role back', async () => {
      const revise = new ReviseRole(world.roles, world.accountRoles, world.changes, world.transactions);
      world.roles.interleaveAtNextFindActive(deleteCuration);
      const draft = { name: 'Curadoria', description: 'Obras.', permissions: ['catalog.review'] };
      const stale = await revise.execute({ roleRef: CURADORIA, actorId: HELENA, expectedVersion: 1, draft, now: NOW });
      expect(stale.errors).toEqual(['ROLE_NOT_FOUND']);
      expect((await world.roles.findByRef(CURADORIA)).instance).toBeNull();
      expect(world.roles.items.get(CURADORIA)?.deletedAt).toEqual(NOW);
      expect(world.changes.items.map((c) => c.action)).toEqual(['role.deleted']);
    });

    const assignCurationToPaulo = () =>
      new AssignRoles(world.roles, world.accountRoles, world.changes, world.directory, world.transactions).execute({
        accountId: PAULO,
        roleRefs: [CURADORIA],
        actorId: HELENA,
        confirmed: true,
        now: NOW,
      });

    test('someone given the role while the delete waited for its lock is in the answer and the log', async () => {
      world.accountRoles.interleaveAtNextLockRole(assignCurationToPaulo);
      const out = await deleteCuration();
      expect(out.errors).toBeUndefined();
      expect(out.instance.affected).toEqual([
        { accountId: LUIZA, losses: CURATION_PERMISSIONS },
        { accountId: PAULO, losses: CURATION_PERMISSIONS },
      ]);
      expect(world.changes.items.map((c) => [c.action, c.changes.before])).toEqual([
        ['role.assigned', null],
        ['role.deleted', expect.objectContaining({ holders: [LUIZA, PAULO] })],
      ]);
      expect(world.accountRoles.of(PAULO)).toEqual([]);
      expect(world.accountRoles.lockedRoleIds).toEqual([CURADORIA]);
    });

    // The fake rolls the delete back to its own start, the interleaved assign included, so this asserts on the results.
    test('someone given a guarded role meanwhile makes the delete ask for confirmation', async () => {
      await givePersonalDataTo(CURADORIA);
      await world.accountRoles.delete(LUIZA, CURADORIA);
      let assigned: Awaited<ReturnType<typeof assignCurationToPaulo>> | undefined;
      world.accountRoles.interleaveAtNextLockRole(async () => {
        assigned = await assignCurationToPaulo();
      });
      expect((await deleteCuration()).errors).toEqual(['CONFIRMATION_REQUIRED']);
      expect(assigned?.errors).toBeUndefined();
      expect((await world.roles.findByRef(CURADORIA)).instance).not.toBeNull();
    });

    test('of two deletes at the same version, only one goes through and logs', async () => {
      world.roles.interleaveAfterNextFindByRef(deleteCuration);
      expect((await deleteCuration()).errors).toEqual(['ROLE_NOT_FOUND']);
      expect(world.changes.items.map((c) => c.action)).toEqual(['role.deleted']);
      expect(rolesOfLuiza()).toEqual([MODERATOR_ROLE]);
    });
  });
});
