import { Injectable } from '@nestjs/common';
import {
  ClubReadingRecordDTO,
  FindClubReadingQuery,
  FindCurrentClubReadingsQuery,
} from '@literaclubs/club';
import { Result } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../db/prisma.service';
import {
  ClubReadingRow,
  dayOf,
  withStagesAndMaterials,
} from './club-reading.prisma';

function toDTO(row: ClubReadingRow): ClubReadingRecordDTO {
  return {
    id: row.id,
    clubId: row.clubId,
    slug: row.slug,
    workId: row.workId,
    editionId: row.editionId,
    totalPages: row.totalPages,
    startsOn: dayOf(row.startsOn),
    concludedAt: row.concludedAt?.toISOString() ?? null,
    createdBy: row.createdBy,
    updatedAt: row.updatedAt.toISOString(),
    stages: row.stages.map((stage) => ({
      id: stage.id,
      position: stage.position,
      pageFrom: stage.pageFrom,
      pageTo: stage.pageTo,
      chapterFrom: stage.chapterFrom,
      chapterTo: stage.chapterTo,
      discussionAt: stage.discussionAt.toISOString(),
    })),
    materials: row.materials.map((material) => ({
      id: material.id,
      stageId: material.stageId,
      kind: material.kind,
      title: material.title,
      description: material.description,
      url: material.url,
      mediaId: material.mediaId,
      videoRole: material.videoRole,
      addedBy: material.addedBy,
      createdAt: material.createdAt.toISOString(),
    })),
  };
}

/** Read side: a live reading of the club by its slug, concluded or not. */
@Injectable()
export class ClubReadingBySlugPrisma implements FindClubReadingQuery {
  constructor(private readonly prisma: PrismaService) {}

  execute(
    clubId: string,
    readingSlug: string,
  ): Promise<Result<ClubReadingRecordDTO | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.clubReading.findFirst({
        where: { clubId, slug: readingSlug, deletedAt: null },
        include: withStagesAndMaterials,
      });
      return Result.ok(row ? toDTO(row) : null);
    });
  }
}

/** Read side: the club's live readings not yet concluded, without their materials. */
@Injectable()
export class CurrentClubReadingsPrisma implements FindCurrentClubReadingsQuery {
  constructor(private readonly prisma: PrismaService) {}

  execute(clubId: string): Promise<Result<ClubReadingRecordDTO[]>> {
    return Result.tryAsync(async () => {
      const rows = await this.prisma.client.clubReading.findMany({
        where: { clubId, deletedAt: null, concludedAt: null },
        include: {
          stages: withStagesAndMaterials.stages,
        } satisfies Prisma.ClubReadingInclude,
        orderBy: [{ startsOn: 'asc' }, { createdAt: 'asc' }],
      });
      return Result.ok(rows.map((row) => toDTO({ ...row, materials: [] })));
    });
  }
}
