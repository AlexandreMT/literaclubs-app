import { SYSTEM_ROLE_DEFAULTS } from '../../../../role';
import { ReviseRole, type ReviseRoleInput } from '../../revise-role.use-case';
import { buildAccessScenario, HELENA, NOW, type AccessScenario } from '../mock/access-scenario.mock';
import { C3_DRAFT } from '../mock/role-draft.mock';

const c3Apply: ReviseRoleInput = {
  roleRef: 'moderator',
  actorId: HELENA,
  expectedVersion: 1,
  draft: C3_DRAFT,
  now: NOW,
};
const MODERATOR_BEFORE = [...SYSTEM_ROLE_DEFAULTS.moderator.permissions];

describe('ReviseRole', () => {
  let world: AccessScenario;
  let revise: ReviseRole;

  beforeEach(() => {
    world = buildAccessScenario();
    revise = new ReviseRole(world.roles, world.accountRoles, world.changes, world.transactions);
  });

  const moderatorUnchanged = () => {
    const stored = world.roles.byKey('moderator');
    expect([stored.version, stored.permissions]).toEqual([1, MODERATOR_BEFORE]);
  };

  test.each<[unknown]>([[undefined], ['true'], [1], [false]])(
    'confirmed=%p is not a confirmation',
    async (confirmed) => {
      expect((await revise.execute({ ...c3Apply, confirmed })).errors).toEqual(['CONFIRMATION_REQUIRED']);
      expect(world.roles.byKey('moderator').version).toBe(1);
      expect(world.changes.items).toEqual([]);
    },
  );

  test('applies with confirmation, bumps the version and logs before/after with the reason', async () => {
    const out = (await revise.execute({ ...c3Apply, confirmed: true, reason: 'Banimentos a partir de dezembro.' }))
      .instance;
    expect([out.version, out.peopleChanging]).toEqual([2, 4]);
    expect(out.role).toEqual({
      ref: 'moderator',
      id: world.roles.byKey('moderator').id,
      key: 'moderator',
      name: 'Moderação',
    });
    expect(world.changes.items[0]).toMatchObject({
      action: 'role.updated',
      actorId: HELENA,
      reason: 'Banimentos a partir de dezembro.',
    });
    expect(world.changes.items[0]?.changes.after).toMatchObject({ version: 2 });
  });

  test('stores the draft and logs the four fields before and after', async () => {
    await revise.execute({ ...c3Apply, confirmed: true });
    const stored = world.roles.byKey('moderator');
    expect([stored.version, stored.permissions, stored.updatedBy]).toEqual([
      2,
      [
        'reports.review',
        'content.hide',
        'account.warn',
        'account.suspend',
        'account.ban',
        'club.suspend',
        'account.view_personal',
        'metrics.view',
      ],
      HELENA,
    ]);
    const { name, description } = SYSTEM_ROLE_DEFAULTS.moderator;
    expect(world.changes.items[0]?.changes).toEqual({
      before: { name, description, permissions: MODERATOR_BEFORE, version: 1 },
      after: { name, description, permissions: stored.permissions, version: 2 },
    });
    expect([world.changes.items[0]?.targetId, world.changes.items[0]?.reason]).toEqual([stored.id, null]);
  });

  test('a change without guarded permissions needs no confirmation', async () => {
    const draft = { ...C3_DRAFT, permissions: MODERATOR_BEFORE.filter((key) => key !== 'links.manage') };
    const out = await revise.execute({ ...c3Apply, draft });
    expect(out.instance).toMatchObject({ version: 2, peopleChanging: 4 });
  });

  test('a version moved between load and save is a conflict and logs nothing', async () => {
    world.roles.bumpOnNextUpdate('moderator'); // the fake stores another version right before the update
    expect((await revise.execute({ ...c3Apply, confirmed: true })).errors).toEqual(['ROLE_VERSION_CONFLICT']);
    expect(world.changes.items).toEqual([]);
    expect(world.roles.byKey('moderator').permissions).toEqual(MODERATOR_BEFORE);
  });

  test('a failure after the role is written rolls the whole change back', async () => {
    world.changes.failNextAppend();
    expect((await revise.execute({ ...c3Apply, confirmed: true })).errors).toEqual(['APPEND_FAILED']);
    moderatorUnchanged();
    expect(world.changes.items).toEqual([]);
  });

  test('a reason over the limit fails before anything is written', async () => {
    expect((await revise.execute({ ...c3Apply, confirmed: true, reason: 'x'.repeat(501) })).errors).toEqual([
      'ACCESS_CHANGE_REASON_TOO_LONG',
    ]);
    moderatorUnchanged();
  });

  test.each<[string, Partial<ReviseRoleInput>, string]>([
    ['a stale version', { expectedVersion: 9 }, 'ROLE_VERSION_CONFLICT'],
    ['a version as a string', { expectedVersion: '2' }, 'ROLE_VERSION_INVALID'],
    ['an unknown role', { roleRef: 'nope' }, 'ROLE_NOT_FOUND'],
    ['permissions as a string', { draft: { ...C3_DRAFT, permissions: 'account.ban' } }, 'PERMISSION_UNKNOWN'],
    ['permissions as numbers', { draft: { ...C3_DRAFT, permissions: [1] } }, 'PERMISSION_UNKNOWN'],
    ['a numeric name', { draft: { ...C3_DRAFT, name: 42 } }, 'ROLE_NAME_TOO_SHORT'],
    [
      'roles.manage outside super admin',
      { draft: { ...C3_DRAFT, permissions: ['roles.manage'] } },
      'CRITICAL_PERMISSION_SUPER_ADMIN_ONLY',
    ],
  ])('%s fails with %s and stores nothing', async (_label, override, code) => {
    expect((await revise.execute({ ...c3Apply, confirmed: true, ...override })).errors).toEqual([code]);
    moderatorUnchanged();
    expect(world.changes.items).toEqual([]);
  });

  test('roles.manage cannot leave super admin', async () => {
    const draft = { ...C3_DRAFT, permissions: ['account.ban'] };
    expect((await revise.execute({ ...c3Apply, roleRef: 'super_admin', draft, confirmed: true })).errors).toEqual([
      'CRITICAL_PERMISSION_LOCKED',
    ]);
  });
});
