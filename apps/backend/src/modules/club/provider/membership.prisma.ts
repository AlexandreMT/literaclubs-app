import { Injectable } from '@nestjs/common';
import {
  Membership,
  MembershipProps,
  MembershipRepository,
} from '@literaclubs/club';
import { Result, TransactionContext } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

const withPeriods = {
  periods: { orderBy: { joinedAt: 'asc' } },
} satisfies Prisma.MembershipInclude;

type MembershipRow = Prisma.MembershipGetPayload<{
  include: typeof withPeriods;
}>;

function toDomain(row: MembershipRow): Result<Membership> {
  return Membership.tryCreate({
    id: row.id,
    clubId: row.clubId,
    accountId: row.accountId,
    role: row.role as MembershipProps['role'],
    status: row.status as MembershipProps['status'],
    permissions: row.permissions as MembershipProps['permissions'],
    periods: row.periods.map((period) => ({
      id: period.id,
      joinedAt: period.joinedAt,
      leftAt: period.leftAt,
      exitReason: period.exitReason,
      createdAt: period.createdAt,
      updatedAt: period.updatedAt,
    })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

/** Prisma repository for the `Membership` aggregate and its periods. */
@Injectable()
export class MembershipPrisma implements MembershipRepository {
  constructor(private readonly prisma: PrismaService) {}

  private clientOf(tx?: TransactionContext): Prisma.TransactionClient {
    return (
      (tx as PrismaTransactionContext | undefined)?.client ?? this.prisma.client
    );
  }

  async create(
    membership: Membership,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      const props = membership.props;
      await this.clientOf(tx).membership.create({
        data: {
          id: membership.id,
          clubId: props.clubId,
          accountId: props.accountId,
          role: props.role,
          status: props.status,
          permissions: [...props.permissions],
          createdAt: membership.createdAt,
          updatedAt: membership.updatedAt,
          periods: {
            create: props.periods.map((period) => ({
              id: period.id as string,
              joinedAt: period.joinedAt,
              leftAt: period.leftAt,
              exitReason: period.exitReason,
            })),
          },
        },
      });
    });
  }

  async findByClubAndAccount(
    clubId: string,
    accountId: string,
  ): Promise<Result<Membership | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.membership.findUnique({
        where: { clubId_accountId: { clubId, accountId } },
        include: withPeriods,
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }
}
