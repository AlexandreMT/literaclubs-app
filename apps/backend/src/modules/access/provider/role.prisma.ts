import { Injectable } from '@nestjs/common';
import {
  AccessErrors,
  Role,
  RoleQuery,
  RoleRecordDTO,
  RoleRepository,
  SystemRoleKey,
} from '@literaclubs/access';
import {
  Id,
  PlatformPermission,
  Result,
  sortByCatalog,
  TransactionContext,
} from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

type Client = Prisma.TransactionClient;

const withPermissions = {
  permissions: { select: { permissionKey: true } },
} as const;

const withPermissionsAndHolders = {
  ...withPermissions,
  accounts: { select: { accountId: true } },
} as const;

type RoleRow = Prisma.RoleGetPayload<{ include: typeof withPermissions }>;
type RoleRecordRow = Prisma.RoleGetPayload<{
  include: typeof withPermissionsAndHolders;
}>;

const active = { deletedAt: null } as const;

function keysOf(row: RoleRow): PlatformPermission[] {
  return row.permissions.map(
    (link) => link.permissionKey as PlatformPermission,
  );
}

function toDomain(row: RoleRow): Result<Role> {
  return Role.tryCreate({
    id: row.id,
    key: row.key as SystemRoleKey | null,
    name: row.name,
    description: row.description,
    permissions: keysOf(row),
    version: row.version,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
  });
}

function toDTO(row: RoleRecordRow): RoleRecordDTO {
  return {
    id: row.id,
    key: row.key as SystemRoleKey | null,
    name: row.name,
    description: row.description,
    isSystem: row.isSystem,
    permissions: sortByCatalog(keysOf(row)),
    version: row.version,
    holderIds: row.accounts.map((holder) => holder.accountId),
    updatedAt: row.updatedAt.toISOString(),
    updatedById: row.updatedBy,
  };
}

/** A uuid finds by id, anything else by key; only active roles. */
function byRef(ref: string): Prisma.RoleWhereInput {
  return Id.tryCreate(ref).isOk
    ? { ...active, id: ref.trim().toLowerCase() }
    : { ...active, key: ref };
}

function allOk<T>(results: Result<T>[]): Result<T[]> {
  const combined = Result.combine(results);
  return combined.isFailure
    ? Result.fail(combined.errors)
    : Result.ok([...combined.instance]);
}

export async function findRoleByRef(
  client: Client,
  ref: string,
): Promise<Result<Role | null>> {
  const row = await client.role.findFirst({
    where: byRef(ref),
    include: withPermissions,
  });
  return row ? toDomain(row) : Result.ok(null);
}

export async function createRole(client: Client, role: Role): Promise<void> {
  await client.role.create({
    data: {
      id: role.id,
      key: role.key,
      name: role.name,
      description: role.description,
      isSystem: role.isSystem,
      version: role.version,
      createdAt: role.createdAt,
      updatedAt: role.updatedAt,
      updatedBy: role.updatedBy,
      deletedAt: role.deletedAt,
      permissions: {
        create: role.permissions.map((permissionKey) => ({ permissionKey })),
      },
    },
  });
}

/** Writes over the stored role only when it is active and at expectedVersion, then replaces its permissions. */
export async function updateRole(
  client: Client,
  role: Role,
  expectedVersion: number,
): Promise<Result<void>> {
  const { count } = await client.role.updateMany({
    where: { id: role.id, version: expectedVersion, ...active },
    data: {
      name: role.name,
      description: role.description,
      version: role.version,
      updatedAt: role.updatedAt,
      updatedBy: role.updatedBy,
      deletedAt: role.deletedAt,
    },
  });
  if (count === 0) {
    const stored = await client.role.findUnique({ where: { id: role.id } });
    return Result.fail(
      !stored || stored.deletedAt !== null
        ? AccessErrors.ROLE_NOT_FOUND
        : AccessErrors.ROLE_VERSION_CONFLICT,
    );
  }
  await client.rolePermission.deleteMany({ where: { roleId: role.id } });
  await client.rolePermission.createMany({
    data: role.permissions.map((permissionKey) => ({
      roleId: role.id,
      permissionKey,
    })),
  });
  return Result.ok();
}

@Injectable()
export class RolePrisma implements RoleRepository, RoleQuery {
  constructor(private readonly prisma: PrismaService) {}

  private clientOf(tx?: TransactionContext): Client {
    return (
      (tx as PrismaTransactionContext | undefined)?.client ?? this.prisma.client
    );
  }

  async create(role: Role, tx?: TransactionContext): Promise<Result<void>> {
    return Result.tryAsync(() => createRole(this.clientOf(tx), role));
  }

  async findByRef(
    ref: string,
    tx?: TransactionContext,
  ): Promise<Result<Role | null>> {
    return Result.tryAsync(() => findRoleByRef(this.clientOf(tx), ref));
  }

  async findActive(tx?: TransactionContext): Promise<Result<Role[]>> {
    return Result.tryAsync(async () => {
      const rows = await this.clientOf(tx).role.findMany({
        where: active,
        include: withPermissions,
        orderBy: { createdAt: 'asc' },
      });
      return allOk(rows.map(toDomain));
    });
  }

  async update(
    role: Role,
    expectedVersion: number,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    return Result.tryAsync(() =>
      tx
        ? updateRole(this.clientOf(tx), role, expectedVersion)
        : this.prisma.runInTransaction((context) =>
            updateRole(context.client, role, expectedVersion),
          ),
    );
  }

  async list(): Promise<Result<RoleRecordDTO[]>> {
    return Result.tryAsync(async () => {
      const rows = await this.prisma.client.role.findMany({
        where: active,
        include: withPermissionsAndHolders,
        orderBy: { createdAt: 'asc' },
      });
      return rows.map(toDTO);
    });
  }

  async findRecordByRef(ref: string): Promise<Result<RoleRecordDTO | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.role.findFirst({
        where: byRef(ref),
        include: withPermissionsAndHolders,
      });
      return row ? toDTO(row) : null;
    });
  }
}
