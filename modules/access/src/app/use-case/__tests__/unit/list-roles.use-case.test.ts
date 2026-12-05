import { PLATFORM_PERMISSIONS } from '@literaclubs/shared';
import { Role } from '../../../../role';
import { ListRoles } from '../../list-roles.use-case';
import {
  BENEDITO,
  buildAccessScenario,
  CURATION_ROLE,
  MODERATOR_ROLE,
  NOW,
  TOMAS,
  USER_ROLE,
  type AccessScenario,
} from '../mock/access-scenario.mock';

const LIBRARY_ROLE = '00000000-0000-4000-8000-000000000106';
const UNKNOWN_ACCOUNT = '00000000-0000-4000-8000-000000000999';

describe('ListRoles', () => {
  let world: AccessScenario;
  let listRoles: ListRoles;

  beforeEach(() => {
    world = buildAccessScenario();
    listRoles = new ListRoles(world.roles, world.directory);
  });

  const addTeamRole = (id: string, name: string, updatedBy: string | null): void => {
    const role = Role.create({
      id,
      key: null,
      name,
      description: 'Cuida de outra parte do catálogo.',
      permissions: [],
      version: 1,
      updatedBy,
      createdAt: NOW,
      updatedAt: NOW,
    });
    world.roles.items.set(role.id, role);
  };

  test('system roles come first in fixed order, then team roles by name', async () => {
    addTeamRole(LIBRARY_ROLE, 'Acervo', TOMAS);
    const listed = await listRoles.execute();
    expect(listed.instance.map((role) => role.ref)).toEqual([
      'super_admin',
      'moderator',
      'ops_admin',
      'user',
      LIBRARY_ROLE,
      CURATION_ROLE,
    ]);
  });

  test('the user role counts every active account and cannot be assigned', async () => {
    world.directory.activeCount = 12480;
    const roles = (await listRoles.execute()).instance;
    expect(roles.find((role) => role.ref === 'user')).toMatchObject({
      id: USER_ROLE,
      peopleCount: 12480,
      assignable: false,
    });
    expect(roles.filter((role) => !role.assignable).map((role) => role.ref)).toEqual(['user']);
  });

  test('the user role has every permission unavailable and none locked', async () => {
    const user = (await listRoles.execute()).instance.find((role) => role.ref === 'user');
    expect([user?.unavailablePermissions, user?.lockedPermissions]).toEqual([[...PLATFORM_PERMISSIONS], []]);
  });

  test('the other roles count the people who hold them', async () => {
    world.directory.activeCount = 12480;
    const counts = (await listRoles.execute()).instance.map((role) => [role.ref, role.peopleCount]);
    expect(counts).toEqual([
      ['super_admin', 2],
      ['moderator', 5],
      ['ops_admin', 3],
      ['user', 12480],
      [CURATION_ROLE, 1],
    ]);
  });

  test('a holder whose account was removed is not counted, as on the team list', async () => {
    world.directory.accounts.delete(BENEDITO);
    const moderator = (await listRoles.execute()).instance.find((role) => role.ref === 'moderator');
    expect(moderator?.peopleCount).toBe(4);
  });

  test('a role held by nobody counts zero', async () => {
    addTeamRole(LIBRARY_ROLE, 'Acervo', TOMAS);
    const library = (await listRoles.execute()).instance.find((role) => role.ref === LIBRARY_ROLE);
    expect(library?.peopleCount).toBe(0);
  });

  test('the details come from the role: ref, key, permissions, locks, version and date', async () => {
    const moderator = (await listRoles.execute()).instance.find((role) => role.ref === 'moderator');
    expect(moderator).toEqual({
      ref: 'moderator',
      id: MODERATOR_ROLE,
      key: 'moderator',
      name: 'Moderação',
      description: 'Cuida das denúncias e do que aparece nos clubes.',
      isSystem: true,
      permissions: [
        'reports.review',
        'content.hide',
        'account.warn',
        'account.suspend',
        'club.suspend',
        'links.manage',
      ],
      lockedPermissions: [],
      unavailablePermissions: ['roles.manage'],
      assignable: true,
      version: 1,
      peopleCount: 5,
      updatedAt: NOW.toISOString(),
      updatedBy: null,
    });
  });

  test('the system actor is null and a person is named by the directory', async () => {
    const roles = (await listRoles.execute()).instance;
    expect(roles.find((role) => role.ref === 'super_admin')?.updatedBy).toBeNull();
    expect(roles.find((role) => role.ref === CURATION_ROLE)?.updatedBy).toEqual({ id: TOMAS, name: 'Tomás' });
  });

  test('an author the directory no longer knows keeps the id and has no name', async () => {
    addTeamRole(LIBRARY_ROLE, 'Acervo', UNKNOWN_ACCOUNT);
    const library = (await listRoles.execute()).instance.find((role) => role.ref === LIBRARY_ROLE);
    expect(library?.updatedBy).toEqual({ id: UNKNOWN_ACCOUNT, name: null });
  });

  test('a deleted team role is not listed', async () => {
    const curation = world.roles.items.get(CURATION_ROLE)!;
    world.roles.items.set(CURATION_ROLE, curation.softDelete(TOMAS, NOW).instance);
    const refs = (await listRoles.execute()).instance.map((role) => role.ref);
    expect(refs).toEqual(['super_admin', 'moderator', 'ops_admin', 'user']);
  });
});
