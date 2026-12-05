import { randomUUID } from 'node:crypto';
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import {
  AccessChange,
  type AccessChangeRecord,
  CatalogSyncPlanner,
  type CatalogSyncPlan,
  type CatalogSyncState,
  CLUB_MODERATOR_DEFAULTS_TARGET_ID,
  Role,
  RoleChangeLog,
  SYSTEM_ROLE_KEYS,
  type SystemRoleKey,
} from '@literaclubs/access';
import {
  isClubPermission,
  PERMISSION_CATALOG,
  Result,
  type PermissionDefinition,
  type PlatformPermission,
} from '@literaclubs/shared';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaService } from '../../../db/prisma.service';
import { appendAccessChange } from './access-change.prisma';
import { createRole, findRoleByRef, updateRole } from './role.prisma';

type Client = Prisma.TransactionClient;
type ModeratorDefault = CatalogSyncPlan['addModeratorDefaults'][number];

/** Key of the Postgres advisory lock that makes two backends booting together sync one after the other. */
export const PERMISSION_CATALOG_SYNC_LOCK = 26_012;
const SYNC_TIMEOUT_MS = 30_000;
const DELEGABLE = 'delegable';
const SYSTEM: Pick<AccessChangeRecord, 'actorId' | 'action'> = {
  actorId: null,
  action: 'catalog.synced',
};

const isSystemRoleKey = (key: string | null): key is SystemRoleKey =>
  SYSTEM_ROLE_KEYS.some((systemKey) => systemKey === key);

/**
 * Brings the permission table, the system roles and the club moderator defaults in line with the code catalog, in
 * one transaction under an advisory lock. Every change to a role or to the defaults is logged as `catalog.synced`
 * with no actor. A step that fails throws, so the transaction rolls back and the result is a failure.
 */
export async function syncPermissionCatalog(
  client: PrismaClient,
  catalog: readonly PermissionDefinition[] = PERMISSION_CATALOG,
  now: Date = new Date(),
): Promise<Result<CatalogSyncPlan>> {
  return Result.tryAsync(() =>
    client.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(${PERMISSION_CATALOG_SYNC_LOCK})`;
        const plan = await planSync(tx, catalog);
        await logRolesLosingKeys(tx, plan.remove, now);
        const goneDefaults = await defaultFlagsOf(tx, plan.remove);
        await tx.permission.deleteMany({ where: { key: { in: plan.remove } } });
        await writePermissions(tx, plan);
        await createSystemRoles(tx, plan.createSystemRoles, now);
        await grantToSuperAdmin(tx, plan.grantToSuperAdmin, now);
        await syncModeratorDefaults(tx, plan, goneDefaults, now);
        return plan;
      },
      { timeout: SYNC_TIMEOUT_MS, maxWait: SYNC_TIMEOUT_MS },
    ),
  );
}

/** The planner's answer, plus the delegable keys whose default row went missing (drift). */
async function planSync(
  tx: Client,
  catalog: readonly PermissionDefinition[],
): Promise<CatalogSyncPlan> {
  const state = await readState(tx);
  const plan = CatalogSyncPlanner.plan(catalog, state);
  const stored = new Map(state.permissions.map((row) => [row.key, row]));
  const withDefault = new Set(
    (
      await tx.clubModeratorDefault.findMany({
        select: { permissionKey: true },
      })
    ).map((row) => row.permissionKey),
  );
  const drift = catalog.flatMap((definition): ModeratorDefault[] =>
    definition.category === DELEGABLE &&
    stored.get(definition.key)?.category === DELEGABLE &&
    !withDefault.has(definition.key) &&
    isClubPermission(definition.key)
      ? [
          {
            permission: definition.key,
            enabled: definition.moderatorDefault === true,
          },
        ]
      : [],
  );
  return {
    ...plan,
    addModeratorDefaults: [...plan.addModeratorDefaults, ...drift],
  };
}

async function readState(tx: Client): Promise<CatalogSyncState> {
  const permissions = await tx.permission.findMany({
    select: { key: true, scope: true, area: true, flag: true, category: true },
  });
  const systemRoles = await tx.role.findMany({
    where: { key: { not: null } },
    select: { key: true },
  });
  return {
    permissions,
    existingSystemRoles: systemRoles
      .map((role) => role.key)
      .filter(isSystemRoleKey),
  };
}

async function append(tx: Client, record: AccessChangeRecord): Promise<void> {
  const change = AccessChange.record(record);
  change.validator.throwsIfFailed();
  await appendAccessChange(tx, change.instance);
}

/**
 * Read from the raw rows before the delete, because the cascade takes the links with it and `toDomain` would refuse
 * a key the code no longer knows.
 */
async function logRolesLosingKeys(
  tx: Client,
  removed: readonly string[],
  now: Date,
): Promise<void> {
  if (removed.length === 0) return;
  const roles = await tx.role.findMany({
    where: {
      deletedAt: null,
      permissions: { some: { permissionKey: { in: [...removed] } } },
    },
    include: { permissions: { select: { permissionKey: true } } },
  });
  for (const role of roles) {
    const before = role.permissions.map((link) => link.permissionKey).sort();
    const after = before.filter((key) => !removed.includes(key));
    await tx.role.update({
      where: { id: role.id },
      data: { version: role.version + 1, updatedBy: null, updatedAt: now },
    });
    await append(tx, {
      ...SYSTEM,
      targetId: role.id,
      changes: {
        before: { permissions: before, version: role.version },
        after: { permissions: after, version: role.version + 1 },
      },
      now,
    });
  }
}

async function writePermissions(
  tx: Client,
  plan: CatalogSyncPlan,
): Promise<void> {
  const rowOf = (definition: PermissionDefinition) => ({
    scope: definition.scope,
    area: definition.area,
    flag: definition.flag,
    category: definition.category,
  });
  if (plan.insert.length > 0) {
    await tx.permission.createMany({
      data: plan.insert.map((definition) => ({
        key: definition.key,
        ...rowOf(definition),
      })),
    });
  }
  for (const definition of plan.update) {
    await tx.permission.update({
      where: { key: definition.key },
      data: rowOf(definition),
    });
  }
}

/** A new system role starts with its seed permissions (the full catalog for super_admin). */
async function createSystemRoles(
  tx: Client,
  keys: readonly SystemRoleKey[],
  now: Date,
): Promise<void> {
  for (const key of keys) {
    const role = Role.createSystemRole(key, { id: randomUUID(), now });
    role.validator.throwsIfFailed();
    await createRole(tx, role.instance);
    await append(tx, {
      ...RoleChangeLog.created(role.instance, { actorId: null, now }),
      ...SYSTEM,
    });
  }
}

async function grantToSuperAdmin(
  tx: Client,
  keys: readonly PlatformPermission[],
  now: Date,
): Promise<void> {
  if (keys.length === 0) return;
  const found = await findRoleByRef(tx, 'super_admin');
  found.validator.throwsIfFailed().throwsIfNull('ROLE_NOT_FOUND');
  const before = found.instance!;
  const after = before.grantPermissions(keys, now);
  after.validator.throwsIfFailed();
  (
    await updateRole(tx, after.instance, before.version)
  ).validator.throwsIfFailed();
  await append(tx, {
    ...RoleChangeLog.updated(before, after.instance, { actorId: null, now }),
    ...SYSTEM,
  });
}

/** The stored default of each key, read from the raw rows (a key the code dropped has no `ClubPermission` type). */
async function defaultFlagsOf(
  tx: Client,
  keys: readonly string[],
): Promise<Record<string, boolean>> {
  if (keys.length === 0) return {};
  const rows = await tx.clubModeratorDefault.findMany({
    where: { permissionKey: { in: [...keys] } },
  });
  return Object.fromEntries(
    rows.map((row) => [row.permissionKey, row.enabled]),
  );
}

/**
 * One `catalog.synced` entry for everything the defaults lose or gain: rows the plan adds or removes, and the rows
 * of keys gone from the code (`goneDefaults`, read before the permission delete took them by cascade).
 */
async function syncModeratorDefaults(
  tx: Client,
  plan: CatalogSyncPlan,
  goneDefaults: Record<string, boolean>,
  now: Date,
): Promise<void> {
  const added = plan.addModeratorDefaults;
  const removed = plan.removeModeratorDefaults;
  if (
    added.length === 0 &&
    removed.length === 0 &&
    Object.keys(goneDefaults).length === 0
  ) {
    return;
  }

  const affected = [...added.map((entry) => entry.permission), ...removed];
  const flagsOf = () => defaultFlagsOf(tx, affected);

  const before = { ...goneDefaults, ...(await flagsOf()) };
  await tx.clubModeratorDefault.deleteMany({
    where: { permissionKey: { in: removed } },
  });
  await tx.clubModeratorDefault.createMany({
    data: added.map(({ permission, enabled }) => ({
      permissionKey: permission,
      enabled,
      updatedAt: now,
      updatedBy: null,
    })),
    skipDuplicates: true,
  });
  await append(tx, {
    ...SYSTEM,
    targetId: CLUB_MODERATOR_DEFAULTS_TARGET_ID,
    changes: {
      before: { defaults: before },
      after: { defaults: await flagsOf() },
    },
    now,
  });
}

/** Runs the sync when the application starts; a failed sync stops the boot. */
@Injectable()
export class PermissionCatalogSync implements OnApplicationBootstrap {
  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap(): Promise<void> {
    const result = await syncPermissionCatalog(this.prisma.client);
    if (result.isFailure) {
      throw new Error(
        `Permission catalog sync failed: ${result.errors.join(', ')}`,
      );
    }
  }
}
