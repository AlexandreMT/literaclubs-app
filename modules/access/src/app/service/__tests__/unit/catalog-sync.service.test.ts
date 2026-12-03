import { PERMISSION_CATALOG, type PermissionDefinition } from '@literaclubs/shared';
import { SYSTEM_ROLE_KEYS } from '../../../../role';
import { CatalogSyncPlanner, type CatalogSyncState, type StoredPermission } from '../../catalog-sync.service';

function stored(definition: PermissionDefinition): StoredPermission {
  return {
    key: definition.key,
    scope: definition.scope,
    area: definition.area,
    flag: definition.flag,
    category: definition.category,
  };
}

const synced: CatalogSyncState = {
  permissions: PERMISSION_CATALOG.map(stored),
  existingSystemRoles: [...SYSTEM_ROLE_KEYS],
};

function without(state: CatalogSyncState, key: string): CatalogSyncState {
  return { ...state, permissions: state.permissions.filter((p) => p.key !== key) };
}

function withExtra(state: CatalogSyncState, key: string): CatalogSyncState {
  const extra: StoredPermission = { key, scope: 'platform', area: 'moderation', flag: null, category: null };
  return { ...state, permissions: [...state.permissions, extra] };
}

function changed(state: CatalogSyncState, key: string, patch: Partial<StoredPermission>): CatalogSyncState {
  return { ...state, permissions: state.permissions.map((p) => (p.key === key ? { ...p, ...patch } : p)) };
}

function withCatalogEntry(key: string, patch: Partial<PermissionDefinition>): PermissionDefinition[] {
  return PERMISSION_CATALOG.map((entry): PermissionDefinition => (entry.key === key ? { ...entry, ...patch } : entry));
}

describe('CatalogSyncPlanner', () => {
  test('an empty database gets every key, the four system roles and the club defaults', () => {
    const plan = CatalogSyncPlanner.plan(PERMISSION_CATALOG, { permissions: [], existingSystemRoles: [] });
    expect(plan.insert).toHaveLength(27);
    expect(plan.insert.map((p) => p.key)).toEqual(PERMISSION_CATALOG.map((p) => p.key));
    expect(plan.createSystemRoles).toEqual(['super_admin', 'moderator', 'ops_admin', 'user']);
    expect(plan.grantToSuperAdmin).toEqual([]);
    expect(plan.addModeratorDefaults.filter((d) => d.enabled)).toHaveLength(6);
    expect(plan.addModeratorDefaults).toHaveLength(8);
    expect(plan.remove).toEqual([]);
    expect(plan.update).toEqual([]);
    expect(plan.removeModeratorDefaults).toEqual([]);
  });

  test('the club defaults follow the catalog moderatorDefault, in catalog order', () => {
    const plan = CatalogSyncPlanner.plan(PERMISSION_CATALOG, { permissions: [], existingSystemRoles: [] });
    expect(plan.addModeratorDefaults.slice(-2)).toEqual([
      { permission: 'club.members.remove', enabled: false },
      { permission: 'club.settings.edit', enabled: false },
    ]);
    expect(plan.addModeratorDefaults[0]).toEqual({ permission: 'club.members.approve', enabled: true });
  });

  test('a database in sync gets an empty plan', () => {
    const plan = CatalogSyncPlanner.plan(PERMISSION_CATALOG, synced);
    expect(CatalogSyncPlanner.isEmpty(plan)).toBe(true);
  });

  test('a plan with any step is not empty', () => {
    expect(
      CatalogSyncPlanner.isEmpty(CatalogSyncPlanner.plan(PERMISSION_CATALOG, without(synced, 'metrics.view'))),
    ).toBe(false);
    expect(
      CatalogSyncPlanner.isEmpty(
        CatalogSyncPlanner.plan(PERMISSION_CATALOG, { ...synced, existingSystemRoles: ['super_admin'] }),
      ),
    ).toBe(false);
    expect(CatalogSyncPlanner.isEmpty(CatalogSyncPlanner.plan(PERMISSION_CATALOG, withExtra(synced, 'old.key')))).toBe(
      false,
    );
  });

  test('a new platform key goes to the existing super admin', () => {
    const plan = CatalogSyncPlanner.plan(PERMISSION_CATALOG, without(synced, 'metrics.view'));
    expect(plan.grantToSuperAdmin).toEqual(['metrics.view']);
    expect(plan.insert.map((p) => p.key)).toEqual(['metrics.view']);
    expect(plan.addModeratorDefaults).toEqual([]);
  });

  test('a new platform key is not granted when super_admin does not exist yet', () => {
    const state: CatalogSyncState = {
      ...without(synced, 'metrics.view'),
      existingSystemRoles: ['moderator', 'ops_admin', 'user'],
    };
    const plan = CatalogSyncPlanner.plan(PERMISSION_CATALOG, state);
    expect(plan.grantToSuperAdmin).toEqual([]);
    expect(plan.createSystemRoles).toEqual(['super_admin']);
  });

  test('a new club key is never granted to the super admin', () => {
    const plan = CatalogSyncPlanner.plan(PERMISSION_CATALOG, without(synced, 'club.delete'));
    expect(plan.insert.map((p) => p.key)).toEqual(['club.delete']);
    expect(plan.grantToSuperAdmin).toEqual([]);
  });

  test('a key gone from the code is removed and nothing else changes', () => {
    const plan = CatalogSyncPlanner.plan(PERMISSION_CATALOG, withExtra(synced, 'obsolete.key'));
    expect(plan.remove).toEqual(['obsolete.key']);
    expect(plan.insert).toEqual([]);
    expect(plan.update).toEqual([]);
  });

  test('a changed flag is updated with the catalog definition', () => {
    const plan = CatalogSyncPlanner.plan(PERMISSION_CATALOG, changed(synced, 'audit.view', { flag: null }));
    expect(plan.update.map((p) => p.key)).toEqual(['audit.view']);
    expect(plan.update[0]?.flag).toBe(PERMISSION_CATALOG.find((p) => p.key === 'audit.view')?.flag);
    expect(plan.insert).toEqual([]);
  });

  test.each<[string, Partial<StoredPermission>]>([
    ['scope', { scope: 'club' }],
    ['area', { area: 'catalog' }],
    ['category', { category: 'owner_only' }],
  ])('a changed %s is updated', (_field, patch) => {
    const plan = CatalogSyncPlanner.plan(PERMISSION_CATALOG, changed(synced, 'reports.review', patch));
    expect(plan.update.map((p) => p.key)).toEqual(['reports.review']);
  });

  test('a key that became owner-only leaves the moderator defaults', () => {
    const catalog = withCatalogEntry('club.settings.edit', { category: 'owner_only', moderatorDefault: null });
    const plan = CatalogSyncPlanner.plan(catalog, synced);
    expect(plan.removeModeratorDefaults).toEqual(['club.settings.edit']);
    expect(plan.addModeratorDefaults).toEqual([]);
    expect(plan.update.map((p) => p.key)).toEqual(['club.settings.edit']);
  });

  test('a key that became delegable enters the moderator defaults with its catalog value', () => {
    const state = changed(synced, 'club.delete', { category: 'owner_only' });
    const catalog = withCatalogEntry('club.delete', { category: 'delegable', moderatorDefault: true });
    const plan = CatalogSyncPlanner.plan(catalog, state);
    expect(plan.addModeratorDefaults).toEqual([{ permission: 'club.delete', enabled: true }]);
    expect(plan.removeModeratorDefaults).toEqual([]);
  });

  test('a key that was already delegable does not get its default added again', () => {
    const catalog = withCatalogEntry('club.members.approve', { moderatorDefault: false });
    const plan = CatalogSyncPlanner.plan(catalog, synced);
    expect(plan.addModeratorDefaults).toEqual([]);
  });

  test('an existing system role is never recreated', () => {
    const plan = CatalogSyncPlanner.plan(PERMISSION_CATALOG, {
      ...synced,
      existingSystemRoles: ['super_admin', 'moderator', 'ops_admin'],
    });
    expect(plan.createSystemRoles).toEqual(['user']);
  });

  test('missing system roles are created in SYSTEM_ROLE_KEYS order', () => {
    const plan = CatalogSyncPlanner.plan(PERMISSION_CATALOG, { ...synced, existingSystemRoles: ['moderator'] });
    expect(plan.createSystemRoles).toEqual(['super_admin', 'ops_admin', 'user']);
  });
});
