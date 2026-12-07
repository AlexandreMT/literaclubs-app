import { Injectable } from '@nestjs/common';
import {
  CatalogErrors,
  ExternalProvider,
  ExternalRef,
  Work,
  WorkRepository,
} from '@literaclubs/catalog';
import { Result, TransactionContext } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

type Client = Prisma.TransactionClient;

const UNIQUE_VIOLATION = 'P2002';

const withLinks = {
  authors: { select: { authorId: true }, orderBy: { position: 'asc' } },
  externalRefs: { select: { provider: true, externalId: true } },
} satisfies Prisma.WorkInclude;

type WorkRow = Prisma.WorkGetPayload<{ include: typeof withLinks }>;

function toDomain(row: WorkRow): Result<Work> {
  return Work.tryCreate({
    id: row.id,
    title: row.title,
    authorIds: row.authors.map((link) => link.authorId),
    originalLanguage: row.originalLanguage ?? undefined,
    defaultEditionId: row.defaultEditionId ?? undefined,
    externalRefs: row.externalRefs.map((ref): ExternalRef => ({
      provider: ref.provider as ExternalProvider,
      externalId: ref.externalId,
    })),
    reviewStatus: row.reviewStatus,
    source: {
      provider: row.sourceProvider,
      externalId: row.sourceExternalId,
    },
    createdBy: row.createdBy ?? undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

function columnsOf(work: Work) {
  return {
    title: work.title,
    normalizedTitle: work.normalizedTitle,
    originalLanguage: work.originalLanguage ?? null,
    defaultEditionId: work.defaultEditionId ?? null,
    reviewStatus: work.reviewStatus,
    sourceProvider: work.source.provider,
    sourceExternalId: work.source.externalId ?? null,
    createdBy: work.createdBy ?? null,
    updatedAt: work.updatedAt,
  };
}

function authorLinks(work: Work) {
  return work.authorIds.map((authorId, position) => ({
    workId: work.id,
    authorId,
    position,
  }));
}

function refLinks(work: Work) {
  return work.externalRefs.map((ref) => ({
    workId: work.id,
    provider: ref.provider,
    externalId: ref.externalId,
  }));
}

@Injectable()
export class WorkPrisma implements WorkRepository {
  constructor(private readonly prisma: PrismaService) {}

  private clientOf(tx?: TransactionContext): Client {
    return (
      (tx as PrismaTransactionContext | undefined)?.client ?? this.prisma.client
    );
  }

  /** Runs the steps together: in the caller's transaction, or in a new one. */
  private inTransaction(
    tx: TransactionContext | undefined,
    steps: (client: Client) => Promise<void>,
  ): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      try {
        if (tx) {
          await steps(this.clientOf(tx));
        } else {
          await this.prisma.runInTransaction((context) =>
            steps(context.client),
          );
        }
      } catch (error) {
        // Another work holds one of this work's external refs (a concurrent import of the same book).
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === UNIQUE_VIOLATION
        ) {
          throw new Error(CatalogErrors.WORK_ALREADY_EXISTS);
        }
        throw error;
      }
    });
  }

  async create(work: Work, tx?: TransactionContext): Promise<Result<void>> {
    return this.inTransaction(tx, async (client) => {
      await client.work.create({
        data: { id: work.id, createdAt: work.createdAt, ...columnsOf(work) },
      });
      await client.workAuthor.createMany({ data: authorLinks(work) });
      await client.workExternalRef.createMany({ data: refLinks(work) });
    });
  }

  async update(work: Work, tx?: TransactionContext): Promise<Result<void>> {
    return this.inTransaction(tx, async (client) => {
      await client.work.update({
        where: { id: work.id },
        data: columnsOf(work),
      });
      await client.workAuthor.deleteMany({ where: { workId: work.id } });
      await client.workAuthor.createMany({ data: authorLinks(work) });
      await client.workExternalRef.deleteMany({ where: { workId: work.id } });
      await client.workExternalRef.createMany({ data: refLinks(work) });
    });
  }

  async findById(id: string): Promise<Result<Work | null>> {
    return this.findOne({ id });
  }

  async findByExternalRef(ref: ExternalRef): Promise<Result<Work | null>> {
    return this.findOne({
      externalRefs: {
        some: { provider: ref.provider, externalId: ref.externalId },
      },
    });
  }

  async findByTitleAndFirstAuthor(
    normalizedTitle: string,
    normalizedFirstAuthor: string,
  ): Promise<Result<Work | null>> {
    return this.findOne({
      normalizedTitle,
      authors: {
        some: {
          position: 0,
          author: { normalizedName: normalizedFirstAuthor },
        },
      },
    });
  }

  private findOne(where: Prisma.WorkWhereInput): Promise<Result<Work | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.work.findFirst({
        where,
        include: withLinks,
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      return row ? toDomain(row) : Result.ok(null);
    });
  }
}
