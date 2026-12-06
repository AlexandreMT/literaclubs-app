import { Injectable } from '@nestjs/common';
import { Password, PasswordRepository } from '@literaclubs/account';
import { Result, TransactionContext } from '@literaclubs/shared';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

interface PasswordRow {
  id: string;
  userId: string;
  value: string;
  createdAt: Date;
}

function toDomain(row: PasswordRow): Result<Password> {
  return Password.tryCreate({
    id: row.id,
    userId: row.userId,
    value: row.value,
    createdAt: row.createdAt,
  });
}

@Injectable()
export class PasswordPrisma implements PasswordRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    password: Password,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    const client =
      (tx as PrismaTransactionContext | undefined)?.client ??
      this.prisma.client;
    return Result.tryAsync(async () => {
      await client.password.create({
        data: {
          id: password.id,
          userId: password.userId,
          value: password.value,
          createdAt: password.createdAt,
        },
      });
    });
  }

  async findCurrentByUserId(userId: string): Promise<Result<Password | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.password.findFirst({
        where: { userId },
        orderBy: { createdAt: 'desc' },
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }
}
