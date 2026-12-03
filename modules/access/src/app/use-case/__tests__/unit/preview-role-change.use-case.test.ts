import type { RoleChangePreviewDTO, RoleDraftInput } from '../../../dto';
import { PreviewRoleChange, type PreviewRoleChangeInput } from '../../preview-role-change.use-case';
import {
  BENEDITO,
  buildAccessScenario,
  CAIO,
  CURATION_ROLE,
  JOANA,
  LUIZA,
  ROSA,
  type AccessScenario,
} from '../mock/access-scenario.mock';
import { C3_DRAFT } from '../mock/role-draft.mock';

describe('PreviewRoleChange', () => {
  let world: AccessScenario;
  let preview: PreviewRoleChange;

  beforeEach(() => {
    world = buildAccessScenario();
    preview = new PreviewRoleChange(world.roles, world.accountRoles, world.directory);
  });

  async function previewOf(input: PreviewRoleChangeInput): Promise<RoleChangePreviewDTO> {
    const result = await preview.execute(input);
    expect(result.errors).toBeUndefined();
    return result.instance;
  }

  test('C3 preview: four of five people change; Caio is covered by Operações', async () => {
    const p = await previewOf({ roleRef: 'moderator', expectedVersion: 1, draft: C3_DRAFT });
    expect([p.added, p.removed]).toEqual([['account.ban', 'account.view_personal', 'metrics.view'], ['links.manage']]);
    expect([p.peopleChanging, p.peopleTotal]).toEqual([4, 5]);
    expect(p.people.find((x) => x.account.id === CAIO)?.coveredBy.map((r) => r.ref)).toEqual(['ops_admin']);
    expect(p.permissionCounts.find((c) => c.permission === 'account.ban')).toMatchObject({
      holdersBefore: 4,
      holdersAfter: 8,
    });
    expect(p.confirmation.gained).toEqual(['account.view_personal']);
  });

  test('the preview names the role at the version it was measured against', async () => {
    const p = await previewOf({ roleRef: 'moderator', expectedVersion: 1, draft: C3_DRAFT });
    expect([p.role.ref, p.role.key, p.version]).toEqual(['moderator', 'moderator', 1]);
    expect(p.confirmation).toEqual({ required: true, gained: ['account.view_personal'], lost: [] });
  });

  test('counts list added then removed keys, with the roles that grant each one today, in screen order', async () => {
    const p = await previewOf({ roleRef: 'moderator', expectedVersion: 1, draft: C3_DRAFT });
    expect(
      p.permissionCounts.map((c) => [
        c.permission,
        c.change,
        c.grantedBy.map((r) => r.ref),
        c.holdersBefore,
        c.holdersAfter,
      ]),
    ).toEqual([
      ['account.ban', 'added', ['super_admin', 'ops_admin'], 4, 8],
      ['account.view_personal', 'added', ['super_admin', 'ops_admin'], 4, 8],
      ['metrics.view', 'added', ['super_admin', 'ops_admin'], 4, 8],
      ['links.manage', 'removed', ['super_admin', 'moderator', 'ops_admin'], 8, 4],
    ]);
  });

  test('people who change come first, by name; then those who change nothing', async () => {
    const p = await previewOf({ roleRef: 'moderator', expectedVersion: 1, draft: C3_DRAFT });
    expect(p.people.map((x) => x.account.id)).toEqual([BENEDITO, JOANA, LUIZA, ROSA, CAIO]);
    expect(p.people.find((x) => x.account.id === JOANA)).toMatchObject({
      gains: ['account.ban', 'account.view_personal', 'metrics.view'],
      losses: ['links.manage'],
      coveredBy: [],
    });
    expect(p.people.find((x) => x.account.id === CAIO)).toMatchObject({ gains: [], losses: [] });
  });

  test('emptying a role shows who stops opening the panel; other roles keep the rest open', async () => {
    const p = await previewOf({ roleRef: 'moderator', expectedVersion: 1, draft: { ...C3_DRAFT, permissions: [] } });
    const panel = (id: string) => {
      const person = p.people.find((x) => x.account.id === id);
      return [person?.opensPanelBefore, person?.opensPanelAfter];
    };
    expect(panel(JOANA)).toEqual([true, false]);
    expect(panel(LUIZA)).toEqual([true, true]); // Curadoria still opens it
    expect(panel(CAIO)).toEqual([true, true]);
    expect(p.people.find((x) => x.account.id === LUIZA)?.coveredBy).toEqual([]); // Curadoria has none of these
    expect(p.confirmation.required).toBe(false);
  });

  test('a team role is found by id', async () => {
    const p = await previewOf({
      roleRef: CURATION_ROLE,
      expectedVersion: 1,
      draft: { name: 'Curadoria', description: 'Obras.', permissions: ['catalog.review'] },
    });
    expect([p.role.ref, p.removed, p.peopleTotal, p.peopleChanging]).toEqual([
      CURATION_ROLE,
      ['catalog.edit', 'genres.manage'],
      1,
      1,
    ]);
  });

  test('for the user role, people is empty and the total is 0', async () => {
    const p = await previewOf({
      roleRef: 'user',
      expectedVersion: 1,
      draft: { name: 'Pessoa usuária', description: 'Toda conta.', permissions: [] },
    });
    expect([p.people, p.peopleTotal, p.peopleChanging, p.confirmation.required]).toEqual([[], 0, 0, false]);
  });

  test.each<[string, unknown, string]>([
    ['nope', 1, 'ROLE_NOT_FOUND'],
    ['moderator', 9, 'ROLE_VERSION_CONFLICT'],
    ['moderator', '1', 'ROLE_VERSION_INVALID'],
    ['moderator', '2', 'ROLE_VERSION_INVALID'],
    ['moderator', 0, 'ROLE_VERSION_INVALID'],
    ['moderator', 1.5, 'ROLE_VERSION_INVALID'],
    ['moderator', undefined, 'ROLE_VERSION_INVALID'],
  ])('preview of %p at version %p fails with %s', async (roleRef, expectedVersion, code) =>
    expect((await preview.execute({ roleRef, expectedVersion, draft: C3_DRAFT })).errors).toEqual([code]),
  );

  test('roles.manage on moderator is refused in the preview', async () =>
    expect(
      (
        await preview.execute({
          roleRef: 'moderator',
          expectedVersion: 1,
          draft: { ...C3_DRAFT, permissions: ['roles.manage'] },
        })
      ).errors,
    ).toContain('CRITICAL_PERMISSION_SUPER_ADMIN_ONLY'));

  test.each<[string, Partial<RoleDraftInput>, string]>([
    ['permissions as a string', { permissions: 'account.ban' }, 'PERMISSION_UNKNOWN'],
    ['permissions as numbers', { permissions: [1] }, 'PERMISSION_UNKNOWN'],
    ['an unknown key', { permissions: ['account.fly'] }, 'PERMISSION_UNKNOWN'],
    ['a numeric name', { name: 42 }, 'ROLE_NAME_TOO_SHORT'],
    ['a null description', { description: null }, 'ROLE_DESCRIPTION_TOO_SHORT'],
  ])('a draft with %s fails with %s, never a TypeError message', async (_label, override, code) =>
    expect(
      (await preview.execute({ roleRef: 'moderator', expectedVersion: 1, draft: { ...C3_DRAFT, ...override } })).errors,
    ).toEqual([code]),
  );
});
