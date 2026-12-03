import { GetRole } from '../../get-role.use-case';
import {
  buildAccessScenario,
  CURATION_ROLE,
  NOW,
  SUPER_ADMIN_ROLE,
  TOMAS,
  type AccessScenario,
} from '../mock/access-scenario.mock';

describe('GetRole', () => {
  let world: AccessScenario;
  let getRole: GetRole;

  beforeEach(() => {
    world = buildAccessScenario();
    getRole = new GetRole(world.roles, world.directory);
  });

  test('locks come from the policy and the system actor is null', async () => {
    const superAdmin = (await getRole.execute({ roleRef: 'super_admin' })).instance;
    expect([superAdmin.lockedPermissions, superAdmin.updatedBy]).toEqual([['roles.manage'], null]);
    expect([superAdmin.unavailablePermissions, superAdmin.assignable]).toEqual([[], true]);
  });

  test('a team role is found by its id and carries who last changed it', async () => {
    const curation = (await getRole.execute({ roleRef: CURATION_ROLE })).instance;
    expect(curation).toMatchObject({
      ref: CURATION_ROLE,
      key: null,
      isSystem: false,
      permissions: ['catalog.review', 'catalog.edit', 'genres.manage'],
      lockedPermissions: [],
      unavailablePermissions: ['roles.manage'],
      peopleCount: 1,
      updatedBy: { id: TOMAS, name: 'Tomás' },
    });
  });

  test('a system role is found by its key or by its id', async () => {
    const byKey = (await getRole.execute({ roleRef: 'super_admin' })).instance;
    const byId = (await getRole.execute({ roleRef: SUPER_ADMIN_ROLE })).instance;
    expect([byKey.ref, byId.ref, byId.peopleCount]).toEqual(['super_admin', 'super_admin', 2]);
  });

  test('the user role counts every active account', async () => {
    world.directory.activeCount = 12480;
    const user = (await getRole.execute({ roleRef: 'user' })).instance;
    expect([user.peopleCount, user.assignable]).toEqual([12480, false]);
  });

  test('an unknown ref fails', async () => {
    expect((await getRole.execute({ roleRef: 'nope' })).errors).toContain('ROLE_NOT_FOUND');
  });

  test.each([[''], ['  '], [undefined], [null], [7]])('a ref that is no text fails: %p', async (roleRef) => {
    const result = await getRole.execute({ roleRef: roleRef as unknown as string });
    expect(result.errors).toContain('ROLE_NOT_FOUND');
  });

  test('a deleted role is not found, by its id', async () => {
    const curation = world.roles.items.get(CURATION_ROLE)!;
    world.roles.items.set(CURATION_ROLE, curation.softDelete(TOMAS, NOW).instance);
    expect((await getRole.execute({ roleRef: CURATION_ROLE })).errors).toContain('ROLE_NOT_FOUND');
  });
});
