import { Injectable } from '@nestjs/common';
import { Club, ClubErrors, ClubProps, ClubRepository } from '@literaclubs/club';
import { Result, TransactionContext } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

const UNIQUE_VIOLATION = 'P2002';
const SLUG_UNIQUE_INDEX = 'club_slug_live';
const OPEN_DRAFT_UNIQUE_INDEX = 'club_one_open_draft_per_creator';

export const withGenres = {
  genres: { orderBy: { position: 'asc' } },
} satisfies Prisma.ClubInclude;

export type ClubRow = Prisma.ClubGetPayload<{ include: typeof withGenres }>;

export function toDomain(row: ClubRow): Result<Club> {
  return Club.tryCreate({
    id: row.id,
    slug: row.slug,
    slugCustomized: row.slugCustomized,
    name: row.name,
    description: row.description,
    coverMediaId: row.coverMediaId,
    introVideoUrl: row.introVideoUrl,
    clubType: row.clubType as ClubProps['clubType'],
    genreIds: row.genres.map((genre) => genre.genreId),
    primaryLanguage: row.primaryLanguage,
    countryCode: row.countryCode,
    city: row.city,
    audience: row.audience,
    ageRange: row.ageRange as ClubProps['ageRange'],
    format: row.format as ClubProps['format'],
    meetingCadence: row.meetingCadence as ClubProps['meetingCadence'],
    timeZone: row.timeZone,
    visibility: row.visibility as ClubProps['visibility'],
    joinPolicy: row.joinPolicy as ClubProps['joinPolicy'],
    memberLimit: row.memberLimit,
    rules: row.rules,
    accessModel: row.accessModel as ClubProps['accessModel'],
    memberCount: row.memberCount,
    status: row.status as ClubProps['status'],
    furthestStep: row.furthestStep as ClubProps['furthestStep'],
    creatorId: row.creatorId,
    publishedAt: row.publishedAt,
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

function mapUniqueViolation(error: unknown): string | null {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== UNIQUE_VIOLATION
  ) {
    return null;
  }
  const index = violatedIndexOf(error);
  if (index.includes(OPEN_DRAFT_UNIQUE_INDEX)) {
    return ClubErrors.CLUB_DRAFT_EXISTS;
  }
  if (index.includes(SLUG_UNIQUE_INDEX)) {
    return ClubErrors.CLUB_SLUG_TAKEN;
  }
  return null;
}

function columnsOf(club: Club) {
  const props = club.props;
  return {
    slug: props.slug,
    slugCustomized: props.slugCustomized,
    name: props.name,
    description: props.description,
    coverMediaId: props.coverMediaId,
    introVideoUrl: props.introVideoUrl,
    clubType: props.clubType,
    primaryLanguage: props.primaryLanguage,
    countryCode: props.countryCode,
    city: props.city,
    audience: props.audience,
    ageRange: props.ageRange,
    format: props.format,
    meetingCadence: props.meetingCadence,
    timeZone: props.timeZone,
    visibility: props.visibility,
    joinPolicy: props.joinPolicy,
    memberLimit: props.memberLimit,
    rules: props.rules,
    accessModel: props.accessModel,
    memberCount: props.memberCount,
    status: props.status,
    furthestStep: props.furthestStep,
    publishedAt: props.publishedAt,
    updatedAt: club.updatedAt,
    deletedAt: club.deletedAt,
  };
}

function genreRowsOf(club: Club) {
  return club.props.genreIds.map((genreId, position) => ({
    clubId: club.id,
    genreId,
    position,
  }));
}

/** Prisma repository for the `Club` aggregate and its ordered genres. */
@Injectable()
export class ClubPrisma implements ClubRepository {
  constructor(private readonly prisma: PrismaService) {}

  private clientOf(tx?: TransactionContext): Prisma.TransactionClient {
    return (
      (tx as PrismaTransactionContext | undefined)?.client ?? this.prisma.client
    );
  }

  private async mappedWrite(write: () => Promise<void>): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      try {
        await write();
        return Result.ok();
      } catch (error: unknown) {
        const code = mapUniqueViolation(error);
        if (code !== null) {
          return Result.fail(code);
        }
        throw error;
      }
    });
  }

  async create(club: Club, tx?: TransactionContext): Promise<Result<void>> {
    return this.mappedWrite(async () => {
      await this.clientOf(tx).club.create({
        data: {
          id: club.id,
          creatorId: club.creatorId,
          createdAt: club.createdAt,
          ...columnsOf(club),
          genres: {
            create: genreRowsOf(club).map(({ genreId, position }) => ({
              genreId,
              position,
            })),
          },
        },
      });
    });
  }

  async save(club: Club, tx?: TransactionContext): Promise<Result<void>> {
    const steps = async (client: Prisma.TransactionClient): Promise<void> => {
      await client.club.update({
        where: { id: club.id },
        data: columnsOf(club),
      });
      await client.clubGenre.deleteMany({ where: { clubId: club.id } });
      await client.clubGenre.createMany({ data: genreRowsOf(club) });
    };

    return this.mappedWrite(() =>
      tx === undefined
        ? this.prisma.runInTransaction((context) => steps(context.client))
        : steps(this.clientOf(tx)),
    );
  }

  private findOne(where: Prisma.ClubWhereInput): Promise<Result<Club | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.club.findFirst({
        where: { ...where, deletedAt: null },
        include: withGenres,
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }

  async findById(id: string): Promise<Result<Club | null>> {
    return this.findOne({ id });
  }

  async findOpenDraftOf(creatorId: string): Promise<Result<Club | null>> {
    return this.findOne({ creatorId, status: 'draft' });
  }

  async findSlugHolders(
    slugs: string[],
  ): Promise<Result<{ slug: string; clubId: string }[]>> {
    return Result.tryAsync(async () => {
      const rows = await this.prisma.client.club.findMany({
        where: { slug: { in: slugs }, deletedAt: null },
        select: { id: true, slug: true },
      });
      return Result.ok(
        rows.flatMap((row) =>
          row.slug === null ? [] : [{ slug: row.slug, clubId: row.id }],
        ),
      );
    });
  }
}
