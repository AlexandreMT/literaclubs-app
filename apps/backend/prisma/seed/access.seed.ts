import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  AccountRole,
  SYSTEM_ROLE_KEYS,
  SystemRoleKey,
} from '@literaclubs/access';
import { Id } from '@literaclubs/shared';
import { PrismaClient } from '@prisma/client';
import { syncPermissionCatalog } from '../../src/modules/access/provider/permission-catalog-sync.prisma';

export type AccountRoleSeedRow = { accountId: string; roleKey: string };
export type AccountRoleSeed = { accountId: string; roleKey: SystemRoleKey };

export function loadAccountRoleSeedRows(): AccountRoleSeedRow[] {
  const content = readFileSync(
    join(__dirname, 'data/account-roles.json'),
    'utf-8',
  );
  return JSON.parse(content) as AccountRoleSeedRow[];
}

const isSystemRoleKey = (key: string): key is SystemRoleKey =>
  SYSTEM_ROLE_KEYS.some((systemKey) => systemKey === key);

export function toAccountRoleSeeds(
  rows: AccountRoleSeedRow[],
): AccountRoleSeed[] {
  const seeds: AccountRoleSeed[] = [];
  const refused: string[] = [];

  for (const row of rows) {
    // Id.tryCreate makes up an id for an empty value, so that one is refused before it.
    const accountId = Id.tryCreate(row.accountId || 'empty');
    const problems = [
      ...(accountId.isFailure ? accountId.errors : []),
      ...(isSystemRoleKey(row.roleKey) ? [] : [`unknown role ${row.roleKey}`]),
    ];
    if (problems.length > 0 || accountId.isFailure) {
      refused.push(`${row.accountId} ${row.roleKey}: ${problems.join(', ')}`);
    } else {
      seeds.push({
        accountId: accountId.instance.value,
        roleKey: row.roleKey as SystemRoleKey,
      });
    }
  }

  if (refused.length > 0) {
    throw new Error(`Invalid account role seed rows:\n${refused.join('\n')}`);
  }
  return seeds;
}

/** Syncs the permission catalog (which creates the system roles), then gives each seeded account its role once. */
export async function seedAccess(prisma: PrismaClient): Promise<void> {
  const seeds = toAccountRoleSeeds(loadAccountRoleSeedRows());

  const synced = await syncPermissionCatalog(prisma);
  if (synced.isFailure) {
    throw new Error(
      `Could not sync the permission catalog: ${synced.errors.join(', ')}`,
    );
  }

  for (const seed of seeds) {
    const role = await prisma.role.findFirstOrThrow({
      where: { key: seed.roleKey, deletedAt: null },
      select: { id: true },
    });
    const assignment = AccountRole.tryCreate({
      id: Id.createUUID(),
      accountId: seed.accountId,
      roleId: role.id,
      assignedAt: new Date(),
      assignedBy: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    if (assignment.isFailure) {
      throw new Error(
        `Invalid account role ${seed.accountId} ${seed.roleKey}: ${assignment.errors.join(', ')}`,
      );
    }
    const { accountId, roleId, assignedAt, assignedBy, id } =
      assignment.instance;
    await prisma.accountRole.upsert({
      where: { accountId_roleId: { accountId, roleId } },
      create: { id, accountId, roleId, assignedAt, assignedBy },
      update: {},
    });
  }
}
