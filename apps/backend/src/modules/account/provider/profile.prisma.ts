import { Injectable } from '@nestjs/common';
import { Profile, ProfileRepository } from '@literaclubs/account';
import { Result, TransactionContext } from '@literaclubs/shared';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

interface ProfileRow {
  id: string;
  name: string;
  avatarUrl: string | null;
  bio: string | null;
  countryCode: string | null;
  city: string | null;
  languages: string[];
}

function toDomain(row: ProfileRow): Result<Profile> {
  return Profile.tryCreate({
    id: row.id,
    name: row.name,
    avatarUrl: row.avatarUrl ?? undefined,
    bio: row.bio ?? undefined,
    countryCode: row.countryCode ?? undefined,
    city: row.city ?? undefined,
    languages: row.languages,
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
          bio: profile.bio ?? null,
          countryCode: profile.countryCode ?? null,
          city: profile.city ?? null,
          languages: profile.languages,
        },
      });
    });
  }

  async findById(id: string): Promise<Result<Profile | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.profile.findFirst({
        where: { id, user: { deletedAt: null } },
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }

  async update(
    profile: Profile,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    const client =
      (tx as PrismaTransactionContext | undefined)?.client ??
      this.prisma.client;
    return Result.tryAsync(async () => {
      await client.profile.update({
        where: { id: profile.id },
        data: {
          name: profile.name,
          avatarUrl: profile.avatarUrl ?? null,
          bio: profile.bio ?? null,
          countryCode: profile.countryCode ?? null,
          city: profile.city ?? null,
          languages: profile.languages,
        },
      });
    });
  }
}
