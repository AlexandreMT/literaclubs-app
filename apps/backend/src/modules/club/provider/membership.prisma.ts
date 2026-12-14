import { Injectable } from '@nestjs/common';
import { Membership, MembershipRepository } from '@literaclubs/club';
import { Result, TransactionContext } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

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
}
