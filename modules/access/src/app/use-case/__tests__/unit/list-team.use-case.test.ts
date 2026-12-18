import { AccountRole } from '../../../../account-role';
import { ListTeam } from '../../list-team.use-case';
import {
  BENEDITO,
  buildAccessScenario,
  CAIO,
  CURATION_ROLE,
  HELENA,
  JOANA,
  LUIZA,
  MARINA,
  MODERATOR_ROLE,
  NOW,
  OPS_ADMIN_ROLE,
  PAULO,
  ROSA,
  SUPER_ADMIN_ROLE,
  TOMAS,
  type AccessScenario,
} from '../mock/access-scenario.mock';

describe('ListTeam', () => {
  let world: AccessScenario;
  let listTeam: ListTeam;

  beforeEach(() => {
    world = buildAccessScenario();
    listTeam = new ListTeam(world.accountRoles, world.directory);
  });

  const removeAssignment = (accountId: string, roleId: string): void => {
    for (const [id, assignment] of world.accountRoles.items) {
      if (assignment.accountId === accountId && assignment.roleId === roleId) world.accountRoles.items.delete(id);
    }
  };

  const assign = (accountId: string, roleId: string, assignedBy: string | null): void => {
    const assignment = AccountRole.create({
      id: `00000000-0000-4000-8000-0000000003${String(world.accountRoles.items.size).padStart(2, '0')}`,
      accountId,
      roleId,
      assignedAt: NOW,
      assignedBy,
    });
    world.accountRoles.items.set(assignment.id, assignment);
  };

  const team = async (actorId: string, search?: unknown) => (await listTeam.execute({ actorId, search })).instance;
  const memberOf = async (actorId: string, accountId: string) =>
    (await team(actorId)).find((member) => member.account.id === accountId);

  test('lists everyone who has a role, by name, and leaves out people without one', async () => {
    const names = (await team(HELENA)).map((member) => member.account.name);
    expect(names).toEqual(['Benedito', 'Caio', 'Helena', 'Joana', 'Luiza', 'Marina', 'Rosa', 'Tomás']);
    expect(names).not.toContain('Paulo');
  });

  test('a member carries the account and each role with its date and who assigned it', async () => {
    assign(MARINA, MODERATOR_ROLE, HELENA);
    const marina = await memberOf(JOANA, MARINA);
    expect(marina).toEqual({
      account: {
        id: MARINA,
        name: 'Marina',
        email: 'marina@exemplo.com',
        createdAt: NOW.toISOString(),
        locale: 'pt-BR',
      },
      roles: [
        {
          role: { ref: 'moderator', id: MODERATOR_ROLE, key: 'moderator', name: 'Moderação' },
          assignedAt: NOW.toISOString(),
          assignedBy: { id: HELENA, name: 'Helena' },
          lock: null,
        },
        {
          role: { ref: 'ops_admin', id: OPS_ADMIN_ROLE, key: 'ops_admin', name: 'Operações' },
          assignedAt: NOW.toISOString(),
          assignedBy: null,
          lock: null,
        },
      ],
    });
  });

  test("a member's roles come in screen order, system roles before team roles", async () => {
    const luiza = await memberOf(JOANA, LUIZA);
    expect(luiza?.roles.map((entry) => entry.role.ref)).toEqual(['moderator', CURATION_ROLE]);
  });

  test('search looks only at the team, ignoring blanks around the term', async () => {
    const found = await team(HELENA, '  joana ');
    expect(found.map((member) => member.account.name)).toEqual(['Joana']);
    expect(await team(HELENA, 'paulo')).toEqual([]); // Paulo has no role
  });

  test('an empty or blank search does not filter', async () => {
    expect(await team(HELENA, '   ')).toHaveLength(8);
    expect(await team(HELENA, '')).toHaveLength(8);
    expect(await team(HELENA, undefined)).toHaveLength(8);
  });

  test('a person looked up by e-mail is found', async () => {
    expect((await team(HELENA, 'CAIO@exemplo')).map((member) => member.account.id)).toEqual([CAIO]);
  });

  test('a sole Super admin shows LAST_SUPER_ADMIN, to others and on their own row', async () => {
    removeAssignment(TOMAS, SUPER_ADMIN_ROLE);
    const helena = await memberOf(JOANA, HELENA);
    expect(helena?.roles[0].lock).toBe('LAST_SUPER_ADMIN');
    const self = await memberOf(HELENA, HELENA);
    expect(self?.roles[0].lock).toBe('LAST_SUPER_ADMIN');
  });

  test('with two Super admins the other one can be removed, and only one own role is locked', async () => {
    const tomas = await memberOf(HELENA, TOMAS);
    expect(tomas?.roles.map((entry) => [entry.role.ref, entry.lock])).toEqual([
      ['super_admin', null],
      ['ops_admin', null],
    ]);
    const self = await memberOf(TOMAS, TOMAS);
    expect(self?.roles.map((entry) => [entry.role.ref, entry.lock])).toEqual([
      ['super_admin', 'CANNOT_REMOVE_OWN_SUPER_ADMIN'],
      ['ops_admin', null],
    ]);
  });

  test('the locks count the whole team, not only the people the search shows', async () => {
    const found = await team(JOANA, 'helena');
    expect(found.map((member) => member.roles.map((entry) => entry.lock))).toEqual([[null]]);
    removeAssignment(TOMAS, SUPER_ADMIN_ROLE);
    const alone = await team(JOANA, 'helena');
    expect(alone.map((member) => member.roles.map((entry) => entry.lock))).toEqual([['LAST_SUPER_ADMIN']]);
  });

  test('roles that are not locked never carry a lock, even for the actor themself', async () => {
    const joana = await memberOf(JOANA, JOANA);
    expect(joana?.roles.map((entry) => entry.lock)).toEqual([null]);
  });

  test('a deleted team role is not listed on its people', async () => {
    const curation = world.roles.items.get(CURATION_ROLE)!;
    world.roles.items.set(CURATION_ROLE, curation.softDelete(TOMAS, NOW).instance);
    const luiza = await memberOf(JOANA, LUIZA);
    expect(luiza?.roles.map((entry) => entry.role.ref)).toEqual(['moderator']);
  });

  test('a person who only had the deleted role leaves the team', async () => {
    removeAssignment(LUIZA, MODERATOR_ROLE);
    const curation = world.roles.items.get(CURATION_ROLE)!;
    world.roles.items.set(CURATION_ROLE, curation.softDelete(TOMAS, NOW).instance);
    const ids = (await team(JOANA)).map((member) => member.account.id);
    expect(ids).not.toContain(LUIZA);
    expect([ROSA, BENEDITO, PAULO].filter((id) => ids.includes(id))).toEqual([ROSA, BENEDITO]);
  });
});
