import { Injectable } from '@nestjs/common';
import {
  GoalSettings,
  type GoalSettingsRepository,
} from '@literaclubs/gamification';
import { Result } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../db/prisma.service';

type GoalSettingsRow = Prisma.GoalSettingsGetPayload<object>;

function toDomain(row: GoalSettingsRow): Result<GoalSettings> {
  return GoalSettings.tryCreate({
    accountId: row.accountId,
    goalsEnabled: row.goalsEnabled,
    updatedAt: row.updatedAt,
  });
}

/** Prisma repository for per-account `GoalSettings`. */
@Injectable()
export class GoalSettingsPrisma implements GoalSettingsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async find(accountId: string): Promise<Result<GoalSettings | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.goalSettings.findUnique({
        where: { accountId },
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }

  async save(settings: GoalSettings): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      await this.prisma.client.goalSettings.upsert({
        where: { accountId: settings.accountId },
        create: {
          accountId: settings.accountId,
          goalsEnabled: settings.goalsEnabled,
          updatedAt: settings.updatedAt,
        },
        update: {
          goalsEnabled: settings.goalsEnabled,
          updatedAt: settings.updatedAt,
        },
      });
    });
  }
}
