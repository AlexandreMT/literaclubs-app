import { Injectable } from '@nestjs/common';
import {
  CatalogErrors,
  Edition,
  EditionRepository,
  ExternalRef,
} from '@literaclubs/catalog';
import {
  PartialDate,
  PartialDatePrecision,
  Result,
  TransactionContext,
} from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

type EditionRow = Prisma.EditionGetPayload<object>;

const UNIQUE_VIOLATION = 'P2002';

/** The stored first day and the precision say how much of the date is known. */
function publishedOnOf(row: EditionRow): Result<string | undefined> {
  if (row.publishedOn === null || row.publishedOnPrecision === null) {
    return Result.ok(undefined);
  }
  const date = PartialDate.fromStorage(
    row.publishedOn.toISOString().slice(0, 10),
    row.publishedOnPrecision as PartialDatePrecision,
  );
  return date.isFailure
    ? Result.fail(date.errors)
    : Result.ok(date.instance.value);
}

function toDomain(row: EditionRow): Result<Edition> {
  const publishedOn = publishedOnOf(row);
  if (publishedOn.isFailure) return Result.fail(publishedOn.errors);
  return Edition.tryCreate({
    id: row.id,
    workId: row.workId,
    title: row.title,
    subtitle: row.subtitle ?? undefined,
    isbn10: row.isbn10 ?? undefined,
    isbn13: row.isbn13 ?? undefined,
    publisherName: row.publisherName ?? undefined,
    pageCount: row.pageCount ?? undefined,
    format: row.format,
    language: row.language ?? undefined,
    publishedOn: publishedOn.instance ?? undefined,
    coverUrl: row.coverUrl ?? undefined,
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

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === UNIQUE_VIOLATION
  );
}

@Injectable()
export class EditionPrisma implements EditionRepository {
  constructor(private readonly prisma: PrismaService) {}

  private clientOf(tx?: TransactionContext): Prisma.TransactionClient {
    return (
      (tx as PrismaTransactionContext | undefined)?.client ?? this.prisma.client
    );
  }

  async create(
    edition: Edition,
    tx?: TransactionContext,
  ): Promise<Result<void>> {
    const publishedOn = edition.publishedOn
      ? PartialDate.tryCreate(edition.publishedOn)
      : null;
    if (publishedOn?.isFailure) return Result.fail(publishedOn.errors);

    try {
      await this.clientOf(tx).edition.create({
        data: {
          id: edition.id,
          workId: edition.workId,
          title: edition.title,
          subtitle: edition.subtitle ?? null,
          isbn10: edition.isbn10 ?? null,
          isbn13: edition.isbn13 ?? null,
          publisherName: edition.publisherName ?? null,
          pageCount: edition.pageCount ?? null,
          format: edition.format,
          language: edition.language ?? null,
          publishedOn: publishedOn
            ? new Date(publishedOn.instance.firstDay)
            : null,
          publishedOnPrecision: publishedOn?.instance.precision ?? null,
          coverUrl: edition.coverUrl ?? null,
          reviewStatus: edition.reviewStatus,
          sourceProvider: edition.source.provider,
          sourceExternalId: edition.source.externalId ?? null,
          createdBy: edition.createdBy ?? null,
          createdAt: edition.createdAt,
          updatedAt: edition.updatedAt,
        },
      });
      return Result.ok();
    } catch (error) {
      if (isUniqueViolation(error)) {
        return Result.fail(CatalogErrors.EDITION_ALREADY_EXISTS);
      }
      return Result.fail(
        error instanceof Error ? error.message : 'RESULT_FAILED',
      );
    }
  }

  async findById(id: string): Promise<Result<Edition | null>> {
    return this.findOne({ id });
  }

  async findByIsbn13(isbn13: string): Promise<Result<Edition | null>> {
    return this.findOne({ isbn13 });
  }

  async findBySource(ref: ExternalRef): Promise<Result<Edition | null>> {
    return this.findOne({
      sourceProvider: ref.provider,
      sourceExternalId: ref.externalId,
    });
  }

  private findOne(
    where: Prisma.EditionWhereInput,
  ): Promise<Result<Edition | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.edition.findFirst({ where });
      return row ? toDomain(row) : Result.ok(null);
    });
  }
}
