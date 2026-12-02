import { Injectable } from '@nestjs/common';
import { User, UserErrors, UserRepository } from '@literaclubs/auth';
import { Result, TransactionContext } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

interface UserRow {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

function toDomain(row: UserRow): Result<User> {
  return User.tryCreate({
    id: row.id,
    name: row.name,
    email: row.email,
    avatarUrl: row.avatarUrl ?? undefined,
  });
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
          data: {
            id: user.id,
            name: user.name,
            email: user.email,
            avatarUrl: user.avatarUrl ?? null,
          },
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
}
