import { Injectable } from '@nestjs/common';
import { Quote, QuoteRepository, Visibility } from '@literaclubs/library';
import { Result } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../db/prisma.service';

type QuoteRow = Prisma.QuoteGetPayload<object>;

function toDomain(row: QuoteRow): Result<Quote> {
  return Quote.tryCreate({
    id: row.id,
    accountId: row.accountId,
    libraryItemId: row.libraryItemId,
    readingId: row.readingId ?? undefined,
    text: row.text,
    page: row.page,
    visibility: row.visibility as Visibility,
    deletedAt: row.deletedAt ?? undefined,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

/** Prisma repository for the `Quote` aggregate, returning both live and soft-deleted rows. */
@Injectable()
export class QuotePrisma implements QuoteRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<Result<Quote | null>> {
    return Result.tryAsync(async () => {
      const row = await this.prisma.client.quote.findUnique({ where: { id } });
      return row ? toDomain(row) : Result.ok(null);
    });
  }

  async save(quote: Quote): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      await this.prisma.client.quote.upsert({
        where: { id: quote.id },
        create: {
          id: quote.id,
          accountId: quote.accountId,
          libraryItemId: quote.libraryItemId,
          readingId: quote.readingId ?? null,
          text: quote.text,
          page: quote.page,
          visibility: quote.visibility,
          deletedAt: quote.deletedAt,
          createdAt: quote.createdAt,
          updatedAt: quote.updatedAt,
        },
        update: {
          readingId: quote.readingId ?? null,
          text: quote.text,
          page: quote.page,
          visibility: quote.visibility,
          deletedAt: quote.deletedAt,
          updatedAt: quote.updatedAt,
        },
      });
    });
  }
}
