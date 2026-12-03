import { PLATFORM_PERMISSIONS, type PlatformPermission } from '@literaclubs/shared';
import { Role, type RoleProps } from '../..';
import type { SystemRoleKey } from '../../system-role.constant';

const ID = '00000000-0000-4000-8000-000000000010';
const ACTOR = '00000000-0000-4000-8000-000000000001';
const now = new Date('2026-12-03T10:00:00.000Z');
const later = new Date('2026-12-04T10:00:00.000Z');

const props = (overrides: Partial<RoleProps> = {}): RoleProps => ({
  id: ID,
  key: null,
  name: 'Curadoria de catálogo',
  description: 'Mantém obras.',
  permissions: [],
  version: 1,
  updatedBy: ACTOR,
  createdAt: now,
  updatedAt: now,
  ...overrides,
});

const teamRole = (): Role => Role.create(props());

describe('Role', () => {
  test('a team role starts without permissions at version 1', () => {
    const role = Role.createTeamRole({
      id: ID,
      name: 'Curadoria de catálogo',
      description: 'Mantém obras.',
      actorId: ACTOR,
      now,
    }).instance;
    expect([role.key, role.isSystem, role.ref, role.permissions, role.version]).toEqual([null, false, ID, [], 1]);
  });

  test('a system role is referenced by its key', () => {
    expect(Role.createSystemRole('moderator', { id: ID, now }).instance.ref).toBe('moderator');
  });

  test.each<[SystemRoleKey | null, unknown, string]>([
    [null, ['roles.manage'], 'CRITICAL_PERMISSION_SUPER_ADMIN_ONLY'],
    ['moderator', ['roles.manage'], 'CRITICAL_PERMISSION_SUPER_ADMIN_ONLY'],
    ['super_admin', ['metrics.view'], 'CRITICAL_PERMISSION_LOCKED'],
    ['user', ['metrics.view'], 'USER_ROLE_LOCKED'],
    [null, ['nope.key'], 'PERMISSION_UNKNOWN'],
    [null, [42], 'PERMISSION_UNKNOWN'],
    [null, 'metrics.view', 'PERMISSION_UNKNOWN'],
  ])('key %p with %p fails with %s', (key, permissions, code) => {
    const result = Role.tryCreate(props({ key, permissions: permissions as PlatformPermission[] }));
    expect(result.errors).toContain(code);
  });

  test('permissions are deduplicated and kept in catalog order', () => {
    const role = Role.create(
      props({ key: 'moderator', permissions: ['links.manage', 'reports.review', 'reports.review'] }),
    );
    expect(role.permissions).toEqual(['reports.review', 'links.manage']);
  });

  test.each([
    [' ', 'ROLE_NAME_TOO_SHORT'],
    ['x'.repeat(61), 'ROLE_NAME_TOO_LONG'],
  ])('name %p fails', (name, code) => {
    expect(Role.tryCreate(props({ name })).errors).toContain(code);
  });

  test.each([
    ['', 'ROLE_DESCRIPTION_TOO_SHORT'],
    ['x'.repeat(281), 'ROLE_DESCRIPTION_TOO_LONG'],
  ])('description %p fails', (description, code) => {
    expect(Role.tryCreate(props({ description })).errors).toContain(code);
  });

  test.each([0, -1, 1.5])('version %p is invalid', (version) => {
    expect(Role.tryCreate(props({ version })).errors).toContain('ROLE_VERSION_INVALID');
  });

  test('revise bumps the version and records who changed it', () => {
    const next = Role.create(props({ version: 3 })).revise(
      { name: 'Moderação', description: 'Nova.', permissions: ['reports.review'] },
      ACTOR,
      later,
    ).instance;
    expect([next.version, next.updatedBy, next.updatedAt, next.name]).toEqual([4, ACTOR, later, 'Moderação']);
  });

  test('revise with a non-text name fails with a validation code', () => {
    const result = teamRole().revise({ name: 42, description: 'x', permissions: [] }, ACTOR, later);
    expect(result.errors).toContain('ROLE_NAME_TOO_SHORT');
  });

  test('withDraft applies and validates the draft but keeps the version and the author', () => {
    const next = teamRole().withDraft({ name: 'Curadoria', description: 'Obras.', permissions: ['catalog.edit'] });
    expect([next.instance.name, next.instance.permissions, next.instance.version, next.instance.updatedBy]).toEqual([
      'Curadoria',
      ['catalog.edit'],
      1,
      ACTOR,
    ]);
    expect(
      teamRole().withDraft({ name: 'Curadoria', description: 'Obras.', permissions: 'catalog.edit' }).errors,
    ).toEqual(['PERMISSION_UNKNOWN']);
  });

  test('a team role with non-text name or description fails with validation codes', () => {
    const result = Role.createTeamRole({ id: ID, name: 42, description: null, actorId: ACTOR, now });
    expect(result.errors).toEqual(['ROLE_NAME_TOO_SHORT', 'ROLE_DESCRIPTION_TOO_SHORT']);
  });

  test('toRef names a team role by id and a system role by key', () => {
    expect(teamRole().toRef()).toEqual({ ref: ID, id: ID, key: null, name: 'Curadoria de catálogo' });
    expect(Role.createSystemRole('moderator', { id: ID, now }).instance.toRef()).toEqual({
      ref: 'moderator',
      id: ID,
      key: 'moderator',
      name: 'Moderação',
    });
  });

  test('super admin cannot lose roles.manage through revise', () => {
    const result = Role.createSystemRole('super_admin', { id: ID, now }).instance.revise(
      { name: 'Super admin', description: 'x', permissions: ['metrics.view'] },
      ACTOR,
      now,
    );
    expect(result.errors).toContain('CRITICAL_PERMISSION_LOCKED');
  });

  test('grantPermissions adds keys in catalog order, as the system', () => {
    const role = Role.create(props({ key: 'moderator', permissions: ['links.manage'], updatedBy: ACTOR }));
    const next = role.grantPermissions(['reports.review'], later).instance;
    expect([next.permissions, next.version, next.updatedBy, next.updatedAt]).toEqual([
      ['reports.review', 'links.manage'],
      2,
      null,
      later,
    ]);
  });

  test('system roles cannot be deleted; team roles get deletedAt', () => {
    expect(Role.createSystemRole('moderator', { id: ID, now }).instance.softDelete(ACTOR, now).errors).toContain(
      'SYSTEM_ROLE_NOT_DELETABLE',
    );
    expect(teamRole().softDelete(ACTOR, later).instance.deletedAt).toEqual(later);
  });

  test('deleting bumps the version, so a save made at the old version no longer matches', () => {
    expect(Role.create(props({ version: 3 })).softDelete(ACTOR, later).instance.version).toBe(4);
  });

  test('system defaults match the spec', () => {
    expect(Role.createSystemRole('ops_admin', { id: ID, now }).instance.permissions).toHaveLength(12);
    expect(Role.createSystemRole('moderator', { id: ID, now }).instance.permissions).toHaveLength(6);
    expect(Role.createSystemRole('super_admin', { id: ID, now }).instance.permissions).toEqual([
      ...PLATFORM_PERMISSIONS,
    ]);
    expect(Role.createSystemRole('user', { id: ID, now }).instance.permissions).toEqual([]);
  });
});
