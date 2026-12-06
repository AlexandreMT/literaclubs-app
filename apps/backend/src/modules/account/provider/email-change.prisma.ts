import { Injectable } from '@nestjs/common';
import {
  EmailChange,
  EmailChangeErrors,
  EmailChangeRepository,
} from '@literaclubs/account';
import { Result, TransactionContext } from '@literaclubs/shared';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

interface EmailChangeRow {
  id: string;
  userId: string;
  newEmail: string;
  tokenHash: string;
  expiresAt: Date;
  confirmedAt: Date | null;
  createdAt: Date;
}

function toDomain(row: EmailChangeRow): Result<EmailChange> {
  return EmailChange.tryCreate({
    id: row.id,
    userId: row.userId,
    newEmail: row.newEmail,
    tokenHash: row.tokenHash,
    expiresAt: row.expiresAt,
    confirmedAt: row.confirmedAt ?? undefined,
    createdAt: row.createdAt,
  });
}

@Injectable()
export class EmailChangePrisma implements EmailChangeRepository {
  constructor(private readonly prisma: PrismaService) {}

  private clientOf(tx?: TransactionContext) {
    return (
      (tx as PrismaTransactionContext | undefined)?.client ?? this.prisma.client
    );
  }

  async create(
    change: EmailChange,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    const client = this.clientOf(tx);
    return Result.tryAsync(async () => {
      await client.emailChange.create({
        data: {
          id: change.id,
          userId: change.userId,
          newEmail: change.newEmail,
          tokenHash: change.tokenHash,
          expiresAt: change.expiresAt,
          confirmedAt: change.confirmedAt ?? null,
          createdAt: change.createdAt,
        },
      });
    });
  }

  // Only an unconfirmed row can change, so a link confirms once even under a race.
  async update(
    change: EmailChange,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    const client = this.clientOf(tx);
    return Result.tryAsync(async () => {
      const { count } = await client.emailChange.updateMany({
        where: { id: change.id, confirmedAt: null },
        data: {
          newEmail: change.newEmail,
          expiresAt: change.expiresAt,
          confirmedAt: change.confirmedAt ?? null,
        },
      });
      return count === 0
        ? Result.fail<void>(EmailChangeErrors.EMAIL_CHANGE_LINK_INVALID)
        : Result.ok();
    });
  }

  async findByTokenHash(
    tokenHash: string,
  ): Promise<Result<EmailChange | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.emailChange.findUnique({
        where: { tokenHash },
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }

  async expirePendingByUserId(
    userId: string,
    now: Date,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    const client = this.clientOf(tx);
    return Result.tryAsync(async () => {
      await client.emailChange.updateMany({
        where: { userId, confirmedAt: null, expiresAt: { gt: now } },
        data: { expiresAt: now },
      });
    });
  }
}
