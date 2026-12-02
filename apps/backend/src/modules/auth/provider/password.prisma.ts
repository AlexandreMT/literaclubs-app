import { Injectable } from '@nestjs/common';
import { Password, PasswordRepository } from '@literaclubs/auth';
import { Result, TransactionContext } from '@literaclubs/shared';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

interface PasswordRow {
  id: string;
  value: string;
}

function toDomain(row: PasswordRow): Result<Password> {
  return Password.tryCreate({ id: row.id, value: row.value });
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
        data: { id: password.id, value: password.value },
      });
    });
  }

  async findById(id: string): Promise<Result<Password | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.password.findUnique({
        where: { id },
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }
}
