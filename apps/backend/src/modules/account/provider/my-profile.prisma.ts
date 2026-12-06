import { Injectable } from '@nestjs/common';
import { MyProfileDTO, MyProfileQuery } from '@literaclubs/account';
import { Result } from '@literaclubs/shared';
import { PrismaService } from '../../../db/prisma.service';

interface MyProfileRow {
  id: string;
  email: string;
  profile: {
    name: string;
    bio: string | null;
    countryCode: string | null;
    city: string | null;
    languages: string[];
  } | null;
  passwords: { createdAt: Date }[];
}

function toDTO(row: MyProfileRow): MyProfileDTO | null {
  const changedAt = row.passwords[0]?.createdAt;
  // An account without a profile or a password cannot sign in: treat it as missing.
  if (!row.profile || !changedAt) return null;
  return {
    id: row.id,
    name: row.profile.name,
    email: row.email,
    bio: row.profile.bio,
    countryCode: row.profile.countryCode,
    city: row.profile.city,
    languages: row.profile.languages,
    passwordChangedAt: changedAt.toISOString(),
  };
}

@Injectable()
export class MyProfilePrisma implements MyProfileQuery {
  constructor(private readonly prisma: PrismaService) {}

  async findById(userId: string): Promise<Result<MyProfileDTO | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.user.findFirst({
        where: { id: userId, deletedAt: null },
        select: {
          id: true,
          email: true,
          profile: {
            select: {
              name: true,
              bio: true,
              countryCode: true,
              city: true,
              languages: true,
            },
          },
          passwords: {
            select: { createdAt: true },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });
      return Result.ok(row ? toDTO(row) : null);
    });
  }
}
