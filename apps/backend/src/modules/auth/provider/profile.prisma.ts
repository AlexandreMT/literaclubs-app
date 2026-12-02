import { Injectable } from '@nestjs/common';
import { Profile, ProfileRepository } from '@literaclubs/auth';
import { Result, TransactionContext } from '@literaclubs/shared';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

interface ProfileRow {
  id: string;
  name: string;
  avatarUrl: string | null;
}

function toDomain(row: ProfileRow): Result<Profile> {
  return Profile.tryCreate({
    id: row.id,
    name: row.name,
    avatarUrl: row.avatarUrl ?? undefined,
  });
}

@Injectable()
export class ProfilePrisma implements ProfileRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(
    profile: Profile,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    const client =
      (tx as PrismaTransactionContext | undefined)?.client ??
      this.prisma.client;
    return Result.tryAsync(async () => {
      await client.profile.create({
        data: {
          id: profile.id,
          name: profile.name,
          avatarUrl: profile.avatarUrl ?? null,
        },
      });
    });
  }

  async findById(id: string): Promise<Result<Profile | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.profile.findUnique({
        where: { id },
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }
}
