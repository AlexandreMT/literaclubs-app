import { Injectable } from '@nestjs/common';
import {
  ReadingGoal,
  type ReadingGoalRepository,
} from '@literaclubs/gamification';
import { Result } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../db/prisma.service';

type ReadingGoalRow = Prisma.ReadingGoalGetPayload<object>;

function toDomain(row: ReadingGoalRow): Result<ReadingGoal> {
  return ReadingGoal.tryCreate({
    id: row.id,
    accountId: row.accountId,
    year: row.year,
    targetBooks: row.targetBooks,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

/** Prisma repository for a member's annual `ReadingGoal`. */
@Injectable()
export class ReadingGoalPrisma implements ReadingGoalRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByAccountAndYear(
    accountId: string,
    year: number,
  ): Promise<Result<ReadingGoal | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.readingGoal.findUnique({
        where: { accountId_year: { accountId, year } },
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }

  async save(goal: ReadingGoal): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      await this.prisma.client.readingGoal.upsert({
        where: {
          accountId_year: {
            accountId: goal.accountId,
            year: goal.year,
          },
        },
        create: {
          id: goal.id,
          accountId: goal.accountId,
          year: goal.year,
          targetBooks: goal.targetBooks,
          createdAt: goal.createdAt,
          updatedAt: goal.updatedAt,
        },
        update: {
          targetBooks: goal.targetBooks,
          updatedAt: goal.updatedAt,
        },
      });
    });
  }

  async deleteByAccountAndYear(
    accountId: string,
    year: number,
  ): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      await this.prisma.client.readingGoal.deleteMany({
        where: { accountId, year },
      });
    });
  }
}
