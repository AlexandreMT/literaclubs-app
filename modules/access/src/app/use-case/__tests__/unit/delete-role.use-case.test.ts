import { DeleteRole } from '../../delete-role.use-case';
import {
  buildAccessScenario,
  CURATION_ROLE,
  HELENA,
  LUIZA,
  MODERATOR_ROLE,
  NOW,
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
});
