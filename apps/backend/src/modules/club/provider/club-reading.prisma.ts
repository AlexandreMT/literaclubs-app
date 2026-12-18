import { Injectable } from '@nestjs/common';
import {
  ClubErrors,
  ClubReading,
  ClubReadingMaterialKind,
  ClubReadingRepository,
  ClubReadingVideoRole,
} from '@literaclubs/club';
import { Result, TransactionContext } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

const UNIQUE_VIOLATION = 'P2002';
const SLUG_UNIQUE_INDEX = 'club_reading_slug_live';

export const withStagesAndMaterials = {
  stages: { orderBy: { position: 'asc' } },
  materials: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.ClubReadingInclude;

export type ClubReadingRow = Prisma.ClubReadingGetPayload<{
  include: typeof withStagesAndMaterials;
}>;

/** `startsOn` is a `date` column: Prisma hands it back at UTC midnight, so the UTC day is the stored day. */
export function dayOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function toDomain(row: ClubReadingRow): Result<ClubReading> {
  return ClubReading.tryCreate({
    id: row.id,
    clubId: row.clubId,
    slug: row.slug,
    workId: row.workId,
    editionId: row.editionId,
    totalPages: row.totalPages,
    startsOn: dayOf(row.startsOn),
    concludedAt: row.concludedAt,
    createdBy: row.createdBy,
    stages: row.stages.map((stage) => ({
      id: stage.id,
      position: stage.position,
      pageFrom: stage.pageFrom,
      pageTo: stage.pageTo,
      chapterFrom: stage.chapterFrom,
      chapterTo: stage.chapterTo,
      discussionAt: stage.discussionAt,
      createdAt: stage.createdAt,
      updatedAt: stage.updatedAt,
    })),
    materials: row.materials.map((material) => ({
      id: material.id,
      stageId: material.stageId,
      kind: material.kind as ClubReadingMaterialKind,
      title: material.title,
      description: material.description,
      url: material.url,
      mediaId: material.mediaId,
      videoRole: material.videoRole as ClubReadingVideoRole | null,
      addedBy: material.addedBy,
      createdAt: material.createdAt,
    })),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    deletedAt: row.deletedAt,
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** The index a unique violation came from, read from the driver error, `meta.target` or the message. */
function violatedIndexOf(error: Prisma.PrismaClientKnownRequestError): string {
  const meta = error.meta;
  const driverError = isRecord(meta) ? meta.driverAdapterError : undefined;
  if (isRecord(driverError) && isRecord(driverError.cause)) {
    const constraint = driverError.cause.constraint;
    if (isRecord(constraint) && typeof constraint.index === 'string') {
      return constraint.index;
    }
  }
  if (isRecord(meta) && typeof meta.target === 'string') {
    return meta.target;
  }
  return error.message;
}

function isSlugViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === UNIQUE_VIOLATION &&
    violatedIndexOf(error).includes(SLUG_UNIQUE_INDEX)
  );
}

function columnsOf(reading: ClubReading) {
  const props = reading.props;
  return {
    slug: props.slug,
    workId: props.workId,
    editionId: props.editionId,
    totalPages: props.totalPages,
    startsOn: new Date(`${props.startsOn}T00:00:00.000Z`),
    concludedAt: props.concludedAt,
    updatedAt: reading.updatedAt,
    deletedAt: reading.deletedAt,
  };
}

function stageRowsOf(reading: ClubReading) {
  return reading.stages.map((stage) => ({
    id: stage.id!,
    clubReadingId: reading.id,
    position: stage.position,
    pageFrom: stage.pageFrom,
    pageTo: stage.pageTo,
    chapterFrom: stage.chapterFrom,
    chapterTo: stage.chapterTo,
    discussionAt: stage.discussionAt,
    createdAt: stage.createdAt ?? reading.updatedAt!,
    updatedAt: stage.updatedAt ?? reading.updatedAt!,
  }));
}

function materialRowsOf(reading: ClubReading) {
  return reading.materials.map((material) => ({
    id: material.id!,
    clubReadingId: reading.id,
    stageId: material.stageId,
    kind: material.kind,
    title: material.title,
    description: material.description,
    url: material.url,
    mediaId: material.mediaId,
    videoRole: material.videoRole ?? null,
    addedBy: material.addedBy,
    createdAt: material.createdAt ?? reading.updatedAt!,
  }));
}

/** Prisma repository for the `ClubReading` aggregate with its stages and materials. */
@Injectable()
export class ClubReadingPrisma implements ClubReadingRepository {
  constructor(private readonly prisma: PrismaService) {}

  private clientOf(tx?: TransactionContext): Prisma.TransactionClient {
    return (
      (tx as PrismaTransactionContext | undefined)?.client ?? this.prisma.client
    );
  }

  async create(
    reading: ClubReading,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      try {
        await this.clientOf(tx).clubReading.create({
          data: {
            id: reading.id,
            clubId: reading.clubId,
            createdBy: reading.props.createdBy,
            createdAt: reading.createdAt,
            ...columnsOf(reading),
            stages: { create: stageRowsOf(reading).map(withoutOwner) },
            materials: { create: materialRowsOf(reading).map(withoutOwner) },
          },
        });
        return Result.ok();
      } catch (error: unknown) {
        if (isSlugViolation(error)) {
          return Result.fail(ClubErrors.CLUB_READING_SLUG_TAKEN);
        }
        throw error;
      }
    });
  }

  async save(
    reading: ClubReading,
    expectedUpdatedAt: Date,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    const steps = async (
      client: Prisma.TransactionClient,
    ): Promise<boolean> => {
      // The compare runs on the stored millisecond value; the row lock makes a concurrent writer wait and then miss.
      const updated = await client.clubReading.updateMany({
        where: { id: reading.id, updatedAt: expectedUpdatedAt },
        data: columnsOf(reading),
      });
      if (updated.count === 0) {
        return false;
      }
      await client.clubReadingMaterial.deleteMany({
        where: { clubReadingId: reading.id },
      });
      await client.clubReadingStage.deleteMany({
        where: { clubReadingId: reading.id },
      });
      await client.clubReadingStage.createMany({ data: stageRowsOf(reading) });
      await client.clubReadingMaterial.createMany({
        data: materialRowsOf(reading),
      });
      return true;
    };

    return Result.tryAsync(async () => {
      try {
        const applied =
          tx === undefined
            ? await this.prisma.runInTransaction((context) =>
                steps(context.client),
              )
            : await steps(this.clientOf(tx));
        return applied
          ? Result.ok()
          : Result.fail<void>(ClubErrors.CLUB_READING_CONFLICT);
      } catch (error: unknown) {
        if (isSlugViolation(error)) {
          return Result.fail<void>(ClubErrors.CLUB_READING_CONFLICT);
        }
        throw error;
      }
    });
  }

  private findOne(
    where: Prisma.ClubReadingWhereInput,
  ): Promise<Result<ClubReading | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.clubReading.findFirst({
        where: { ...where, deletedAt: null },
        include: withStagesAndMaterials,
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }

  findById(id: string): Promise<Result<ClubReading | null>> {
    return this.findOne({ id });
  }

  findLiveBySlug(
    clubId: string,
    slug: string,
  ): Promise<Result<ClubReading | null>> {
    return this.findOne({ clubId, slug });
  }

  async findLiveSlugs(
    clubId: string,
    candidates: string[],
  ): Promise<Result<string[]>> {
    return Result.tryAsync(async () => {
      const rows = await this.prisma.client.clubReading.findMany({
        where: { clubId, slug: { in: candidates }, deletedAt: null },
        select: { slug: true },
      });
      return Result.ok(rows.map((row) => row.slug));
    });
  }
}

function withoutOwner<Row extends { clubReadingId: string }>(
  row: Row,
): Omit<Row, 'clubReadingId'> {
  const { clubReadingId: _owner, ...rest } = row;
  return rest;
}
