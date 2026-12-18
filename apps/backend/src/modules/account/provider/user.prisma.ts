import { Injectable } from '@nestjs/common';
import { User, UserErrors, UserRepository } from '@literaclubs/account';
import { Result, TransactionContext } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

interface UserRow {
  id: string;
  email: string;
  locale: string;
}

function toDomain(row: UserRow): Result<User> {
  return User.tryCreate({ id: row.id, email: row.email, locale: row.locale });
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

@Injectable()
export class UserPrisma implements UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(user: User, tx?: TransactionContext): Promise<Result<void>> {
    const client =
      (tx as PrismaTransactionContext | undefined)?.client ??
      this.prisma.client;
    return Result.tryAsync(async () => {
      try {
        await client.user.create({
          data: { id: user.id, email: user.email, locale: user.locale },
        });
        return Result.ok();
      } catch (error: unknown) {
        if (isUniqueViolation(error))
          return Result.fail(UserErrors.EMAIL_ALREADY_IN_USE);
        throw error;
      }
    });
  }

  async findByEmail(email: string): Promise<Result<User | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.user.findUnique({
        where: { email },
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }

  async findById(id: string): Promise<Result<User | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.user.findFirst({
        where: { id, deletedAt: null },
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }

  // The unique e-mail constraint is what catches two people confirming the same address at once.
  async update(user: User, tx?: TransactionContext): Promise<Result<void>> {
    const client =
      (tx as PrismaTransactionContext | undefined)?.client ??
      this.prisma.client;
    return Result.tryAsync(async () => {
      try {
        await client.user.update({
          where: { id: user.id },
          data: { email: user.email, locale: user.locale },
        });
        return Result.ok();
      } catch (error: unknown) {
        if (isUniqueViolation(error))
          return Result.fail(UserErrors.EMAIL_ALREADY_IN_USE);
        throw error;
      }
    });
  }
}
