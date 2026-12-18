import { Injectable } from '@nestjs/common';
import { AccountDirectoryQuery, AccountSummaryDTO } from '@literaclubs/account';
import { Email, Result, resolveAppLocale } from '@literaclubs/shared';
import { PrismaService } from '../../../db/prisma.service';

interface AccountRow {
  id: string;
  email: string;
  locale: string;
  createdAt: Date;
  profile: { name: string } | null;
}

const withProfile = { profile: { select: { name: true } } } as const;

function toDTO(row: AccountRow): AccountSummaryDTO {
  return {
    id: row.id,
    name: row.profile?.name ?? '',
    email: row.email,
    locale: resolveAppLocale(row.locale),
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class AccountDirectoryPrisma implements AccountDirectoryQuery {
  constructor(private readonly prisma: PrismaService) {}

  async findByIds(
    ids: readonly string[],
  ): Promise<Result<AccountSummaryDTO[]>> {
    if (ids.length === 0) return Result.ok([]);
    return Result.tryAsync(async () => {
      const rows = await this.prisma.client.user.findMany({
        where: { id: { in: [...ids] }, deletedAt: null },
        include: withProfile,
      });
      return rows.map(toDTO);
    });
  }

  async findByEmail(email: string): Promise<Result<AccountSummaryDTO | null>> {
    const normalized = Email.tryCreate(email);
    if (normalized.isFailure) return Result.ok(null);
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.user.findFirst({
        where: { email: normalized.instance.value, deletedAt: null },
        include: withProfile,
      });
      return row ? toDTO(row) : null;
    });
  }

  async searchAmong(
    ids: readonly string[],
    term: string,
  ): Promise<Result<AccountSummaryDTO[]>> {
    if (ids.length === 0) return Result.ok([]);
    return Result.tryAsync(async () => {
      const rows = await this.prisma.client.user.findMany({
        where: {
          id: { in: [...ids] },
          deletedAt: null,
          OR: [
            { email: { contains: term, mode: 'insensitive' } },
            { profile: { name: { contains: term, mode: 'insensitive' } } },
          ],
        },
        include: withProfile,
      });
      return rows.map(toDTO);
    });
  }

  async countActive(): Promise<Result<number>> {
    return Result.tryAsync(() =>
      this.prisma.client.user.count({ where: { deletedAt: null } }),
    );
  }
}
