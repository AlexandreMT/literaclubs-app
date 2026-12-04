import { Injectable } from '@nestjs/common';
import {
  AccountRole,
  AccountRoleRepository,
  SystemRoleKey,
  TeamAssignmentDTO,
  TeamQuery,
} from '@literaclubs/access';
import { Result, TransactionContext } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

const ofActiveRole = { role: { deletedAt: null } } as const;

const withRole = {
  role: { select: { id: true, key: true, name: true } },
} as const;

type AccountRoleRow = Prisma.AccountRoleGetPayload<object>;
type TeamRow = Prisma.AccountRoleGetPayload<{ include: typeof withRole }>;

function toDomain(row: AccountRoleRow): Result<AccountRole> {
  return AccountRole.tryCreate({
    id: row.id,
    accountId: row.accountId,
    roleId: row.roleId,
    assignedAt: row.assignedAt,
    assignedBy: row.assignedBy,
    createdAt: row.assignedAt,
    updatedAt: row.assignedAt,
  });
}

function toDTO(row: TeamRow): TeamAssignmentDTO {
  const key = row.role.key as SystemRoleKey | null;
  return {
    accountId: row.accountId,
    role: {
      ref: key ?? row.role.id,
      id: row.role.id,
      key,
      name: row.role.name,
    },
    assignedAt: row.assignedAt.toISOString(),
    assignedById: row.assignedBy,
  };
}

@Injectable()
export class AccountRolePrisma implements AccountRoleRepository, TeamQuery {
  constructor(private readonly prisma: PrismaService) {}

  private clientOf(tx?: TransactionContext): Prisma.TransactionClient {
    return (
      (tx as PrismaTransactionContext | undefined)?.client ?? this.prisma.client
    );
  }

  /**
   * `INSERT … ON CONFLICT DO NOTHING`: an assignment that already exists (a concurrent assign committed first) is
   * skipped instead of raising a unique violation, which would also abort the surrounding transaction.
   */
  async createUnlessHeld(
    assignment: AccountRole,
    tx?: TransactionContext,
  ): Promise<Result<boolean>> {
    return Result.tryAsync(async () => {
      const { count } = await this.clientOf(tx).accountRole.createMany({
        data: [
          {
            id: assignment.id,
            accountId: assignment.accountId,
            roleId: assignment.roleId,
            assignedAt: assignment.assignedAt,
            assignedBy: assignment.assignedBy,
          },
        ],
        skipDuplicates: true,
      });
      return count === 1;
    });
  }

  async delete(
    accountId: string,
    roleId: string,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      await this.clientOf(tx).accountRole.deleteMany({
        where: { accountId, roleId },
      });
    });
  }

  async deleteByRole(
    roleId: string,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      await this.clientOf(tx).accountRole.deleteMany({ where: { roleId } });
    });
  }

  async findAll(tx?: TransactionContext): Promise<Result<AccountRole[]>> {
    return Result.tryAsync(async () => {
      const rows = await this.clientOf(tx).accountRole.findMany({
        where: ofActiveRole,
        orderBy: { assignedAt: 'asc' },
      });
      const combined = Result.combine(rows.map(toDomain));
      return combined.isFailure
        ? Result.fail<AccountRole[]>(combined.errors)
        : Result.ok([...combined.instance]);
    });
  }

  /** Row lock on the role until the transaction ends, so two removals of its holders run one after the other. */
  async lockRole(
    roleId: string,
    tx: TransactionContext,
  ): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      await this.clientOf(tx).$queryRaw<
        { id: string }[]
      >`SELECT id FROM role WHERE id = ${roleId} FOR UPDATE`;
    });
  }

  async list(): Promise<Result<TeamAssignmentDTO[]>> {
    return this.team({});
  }

  async rolesOf(accountId: string): Promise<Result<TeamAssignmentDTO[]>> {
    return this.team({ accountId });
  }

  private async team(
    where: Prisma.AccountRoleWhereInput,
  ): Promise<Result<TeamAssignmentDTO[]>> {
    return Result.tryAsync(async () => {
      const rows = await this.prisma.client.accountRole.findMany({
        where: { ...where, ...ofActiveRole },
        include: withRole,
        orderBy: { assignedAt: 'asc' },
      });
      return rows.map(toDTO);
    });
  }
}
