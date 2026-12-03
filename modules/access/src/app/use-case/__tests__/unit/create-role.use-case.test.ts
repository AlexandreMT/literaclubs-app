import { CreateRole, type CreateRoleInput } from '../../create-role.use-case';
import { buildAccessScenario, HELENA, NOW, type AccessScenario } from '../mock/access-scenario.mock';

const NEW_ID = '00000000-0000-4000-8000-000000000301';

describe('CreateRole', () => {
  let world: AccessScenario;
  let createRole: CreateRole;
  const input: CreateRoleInput = { id: NEW_ID, actorId: HELENA, name: 'Curadoria', description: 'Obras.', now: NOW };

  beforeEach(() => {
    world = buildAccessScenario();
    createRole = new CreateRole(world.roles, world.changes, world.transactions);
  });

  test('creates a team role without permissions and logs it', async () => {
    const ref = (await createRole.execute(input)).instance;
    expect(ref).toEqual({ ref: NEW_ID, id: NEW_ID, key: null, name: 'Curadoria' });
    expect(world.changes.items.map((c) => [c.action, c.actorId])).toEqual([['role.created', HELENA]]);
  });

  test('stores version 1 with no permissions, and logs only the state after', async () => {
    await createRole.execute(input);
    const stored = (await world.roles.findByRef(NEW_ID)).instance;
    expect([stored?.permissions, stored?.version, stored?.updatedBy]).toEqual([[], 1, HELENA]);
    expect(world.changes.items[0]?.changes).toEqual({
      before: null,
      after: { name: 'Curadoria', description: 'Obras.', permissions: [], version: 1 },
    });
    expect(world.changes.items[0]?.targetId).toBe(NEW_ID);
  });

  test('an invalid name stores nothing', async () => {
    expect((await createRole.execute({ ...input, name: '' })).errors).toContain('ROLE_NAME_TOO_SHORT');
    expect(world.changes.items).toEqual([]);
    expect((await world.roles.findByRef(NEW_ID)).instance).toBeNull();
  });

  test.each<[string, Partial<CreateRoleInput>, string]>([
    ['a numeric name', { name: 42 }, 'ROLE_NAME_TOO_SHORT'],
    ['a missing name', { name: undefined }, 'ROLE_NAME_TOO_SHORT'],
    ['an object description', { description: { text: 'Obras.' } }, 'ROLE_DESCRIPTION_TOO_SHORT'],
  ])('%s fails with %s, never a TypeError message', async (_label, override, code) => {
    const result = await createRole.execute({ ...input, ...override });
    expect(result.errors).toEqual([code]);
    expect(world.changes.items).toEqual([]);
  });
});
