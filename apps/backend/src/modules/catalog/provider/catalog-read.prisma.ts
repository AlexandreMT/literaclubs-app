import { Injectable } from '@nestjs/common';
import {
  type EditionFormat,
  type EditionSummaryDTO,
  type FindWorkEditionsQuery,
  type FindWorkSummariesQuery,
  type WorkSummaryDTO,
} from '@literaclubs/catalog';
import {
  PartialDate,
  type PartialDatePrecision,
  Result,
} from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../db/prisma.service';

const UNREVIEWED = 'unreviewed';

type EditionRow = Prisma.EditionGetPayload<object>;

/** The stored first day and the precision say how much of the date is known. */
function publishedOnOf(row: EditionRow): PartialDate | undefined {
  if (row.publishedOn === null || row.publishedOnPrecision === null) {
    return undefined;
  }
  const date = PartialDate.fromStorage(
    row.publishedOn.toISOString().slice(0, 10),
    row.publishedOnPrecision as PartialDatePrecision,
  );
  return date.isFailure ? undefined : date.instance;
}

function toEditionSummary(
  row: EditionRow,
  defaultEditionId: string | null,
): EditionSummaryDTO {
  return {
    editionId: row.id,
    workId: row.workId,
    title: row.title,
    subtitle: row.subtitle ?? undefined,
    isbn13: row.isbn13 ?? undefined,
    publisherName: row.publisherName ?? undefined,
    pageCount: row.pageCount ?? undefined,
    format: row.format as EditionFormat,
    language: row.language ?? undefined,
    publishedOn: publishedOnOf(row)?.value,
    coverUrl: row.coverUrl ?? undefined,
    isDefault: row.id === defaultEditionId,
    unreviewed: row.reviewStatus === UNREVIEWED,
  };
}

const forSummary = {
  authors: {
    orderBy: { position: 'asc' },
    select: { author: { select: { name: true } } },
  },
} satisfies Prisma.WorkInclude;

type SummaryRow = Prisma.WorkGetPayload<{ include: typeof forSummary }>;

function toWorkSummary(
  row: SummaryRow,
  defaultEdition: EditionRow | undefined,
): WorkSummaryDTO {
  return {
    workId: row.id,
    title: row.title,
    authors: row.authors.map((link) => link.author.name),
    unreviewed: row.reviewStatus === UNREVIEWED,
    defaultEdition: defaultEdition
      ? {
          editionId: defaultEdition.id,
          coverUrl: defaultEdition.coverUrl ?? undefined,
          pageCount: defaultEdition.pageCount ?? undefined,
          publishedYear: publishedOnOf(defaultEdition)?.year,
        }
      : null,
  };
}

@Injectable()
export class WorkSummariesPrisma implements FindWorkSummariesQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(workIds: string[]): Promise<Result<WorkSummaryDTO[]>> {
    return Result.tryAsync(async () => {
      if (workIds.length === 0) return [];
      const works = await this.prisma.client.work.findMany({
        where: { id: { in: workIds } },
        include: forSummary,
      });
      const defaultIds = works.flatMap((work) =>
        work.defaultEditionId === null ? [] : [work.defaultEditionId],
      );
      const editions = await this.prisma.client.edition.findMany({
        where: { id: { in: defaultIds } },
      });
      const editionById = new Map(editions.map((row) => [row.id, row]));
      const workById = new Map(works.map((row) => [row.id, row]));
      return workIds.flatMap((id) => {
        const work = workById.get(id);
        if (work === undefined) return [];
        const edition =
          work.defaultEditionId === null
            ? undefined
            : editionById.get(work.defaultEditionId);
        return [toWorkSummary(work, edition)];
      });
    });
  }
}

@Injectable()
export class WorkEditionsPrisma implements FindWorkEditionsQuery {
  constructor(private readonly prisma: PrismaService) {}

  async execute(workId: string): Promise<Result<EditionSummaryDTO[] | null>> {
    return Result.tryAsync(async () => {
      const work = await this.prisma.client.work.findUnique({
        where: { id: workId },
        select: { defaultEditionId: true },
      });
      if (work === null) return Result.ok(null);
      const rows = await this.prisma.client.edition.findMany({
        where: { workId },
        orderBy: { createdAt: 'asc' },
      });
      const editions = rows.map((row) =>
        toEditionSummary(row, work.defaultEditionId),
      );
      return Result.ok([
        ...editions.filter((edition) => edition.isDefault),
        ...editions.filter((edition) => !edition.isDefault),
      ]);
    });
  }
}
