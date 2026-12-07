import { Injectable } from '@nestjs/common';
import {
  type CatalogSearchQuery,
  type OwnSearchHitDTO,
} from '@literaclubs/catalog';
import {
  PartialDate,
  type PartialDatePrecision,
  Result,
} from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../db/prisma.service';

const UNREVIEWED = 'unreviewed';

type Input = Parameters<CatalogSearchQuery['execute']>[0];

const forHit = {
  authors: {
    orderBy: { position: 'asc' },
    select: { author: { select: { name: true, normalizedName: true } } },
  },
  externalRefs: { select: { provider: true, externalId: true } },
  editions: { select: { id: true, isbn13: true } },
} satisfies Prisma.WorkInclude;

type HitRow = Prisma.WorkGetPayload<{ include: typeof forHit }>;

/** The year of the stored first day, read through the precision so that an unknown month is not shown as January. */
function yearOf(row: Prisma.EditionGetPayload<object>): number | undefined {
  if (row.publishedOn === null || row.publishedOnPrecision === null) {
    return undefined;
  }
  const date = PartialDate.fromStorage(
    row.publishedOn.toISOString().slice(0, 10),
    row.publishedOnPrecision as PartialDatePrecision,
  );
  return date.isFailure ? undefined : date.instance.year;
}

@Injectable()
export class CatalogSearchPrisma implements CatalogSearchQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(input: Input): Promise<Result<OwnSearchHitDTO[]>> {
    return Result.tryAsync(async () => {
      const ids = await this.matchingWorkIds(input);
      if (ids.length === 0) return [];
      const works = await this.prisma.client.work.findMany({
        where: { id: { in: ids } },
        include: forHit,
      });
      const defaultIds = works.flatMap((work) =>
        work.defaultEditionId === null ? [] : [work.defaultEditionId],
      );
      const defaults = await this.prisma.client.edition.findMany({
        where: { id: { in: defaultIds } },
      });
      const defaultById = new Map(defaults.map((row) => [row.id, row]));
      const workById = new Map(works.map((row) => [row.id, row]));
      return ids.flatMap((id) => {
        const work = workById.get(id);
        if (work === undefined) return [];
        const edition =
          work.defaultEditionId === null
            ? undefined
            : defaultById.get(work.defaultEditionId);
        return [this.toHit(work, edition)];
      });
    });
  }

  /** Ids of the matching works in title order; the text goes to the database as a bound parameter, never into the SQL. */
  private async matchingWorkIds(input: Input): Promise<string[]> {
    const conditions: Prisma.Sql[] = [];
    if (input.titleText) {
      conditions.push(
        Prisma.sql`w.normalized_title ILIKE ${`%${input.titleText}%`}`,
      );
    }
    if (input.nameText) {
      conditions.push(Prisma.sql`EXISTS (
        SELECT 1 FROM work_author wa JOIN author a ON a.id = wa.author_id
        WHERE wa.work_id = w.id AND a.normalized_name ILIKE ${`%${input.nameText}%`})`);
    }
    if (input.isbn13) {
      conditions.push(Prisma.sql`EXISTS (
        SELECT 1 FROM edition e WHERE e.work_id = w.id AND e.isbn13 = ${input.isbn13})`);
    }
    if (conditions.length === 0) return [];
    const rows = await this.prisma.client.$queryRaw<{ id: string }[]>(
      Prisma.sql`SELECT w.id FROM work w WHERE ${Prisma.join(conditions, ' OR ')}
        ORDER BY w.normalized_title, w.id LIMIT ${input.limit}`,
    );
    return rows.map((row) => row.id);
  }

  private toHit(
    work: HitRow,
    edition: Prisma.EditionGetPayload<object> | undefined,
  ): OwnSearchHitDTO {
    return {
      workId: work.id,
      title: work.title,
      authors: work.authors.map((link) => link.author.name),
      normalizedTitle: work.normalizedTitle,
      normalizedFirstAuthor: work.authors[0]?.author.normalizedName ?? null,
      externalWorkIds: work.externalRefs.map((ref) => ref.externalId),
      isbn13s: work.editions.flatMap((row) =>
        row.isbn13 === null ? [] : [row.isbn13],
      ),
      year: edition ? yearOf(edition) : undefined,
      coverUrl: edition?.coverUrl ?? undefined,
      pageCount: edition?.pageCount ?? undefined,
      unreviewed: work.reviewStatus === UNREVIEWED,
    };
  }
}
