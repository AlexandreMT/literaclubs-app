import { Injectable } from '@nestjs/common';
import {
  ClubCommandInput,
  ClubRecordDTO,
  FindClubBySlugQuery,
  FindOpenClubDraftQuery,
} from '@literaclubs/club';
import { Result } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../db/prisma.service';
import { toDomain, withGenres } from './club.prisma';

async function recordOf(
  prisma: PrismaService,
  where: Prisma.ClubWhereInput,
): Promise<Result<ClubRecordDTO | null>> {
  return Result.tryAsync(async () => {
    const row = await prisma.client.club.findFirst({
      where: { ...where, deletedAt: null },
      include: withGenres,
    });
    if (row === null) {
      return Result.ok(null);
    }
    const club = toDomain(row);
    return club.isFailure
      ? Result.fail<ClubRecordDTO | null>(club.errors)
      : Result.ok(ClubCommandInput.toRecord(club.instance));
  });
}

/** Read side: a live club by its address. */
@Injectable()
export class ClubBySlugPrisma implements FindClubBySlugQuery {
  constructor(private readonly prisma: PrismaService) {}

  execute(slug: string): Promise<Result<ClubRecordDTO | null>> {
    return recordOf(this.prisma, { slug });
  }
}

/** Read side: the open draft a person is filling in, if any. */
@Injectable()
export class OpenClubDraftPrisma implements FindOpenClubDraftQuery {
  constructor(private readonly prisma: PrismaService) {}

  execute(creatorId: string): Promise<Result<ClubRecordDTO | null>> {
    return recordOf(this.prisma, { creatorId, status: 'draft' });
  }
}
