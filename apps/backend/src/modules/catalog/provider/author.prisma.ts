import { Injectable } from '@nestjs/common';
import { Author, AuthorRepository } from '@literaclubs/catalog';
import { Result, TransactionContext } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import {
  PrismaService,
  PrismaTransactionContext,
} from '../../../db/prisma.service';

type AuthorRow = Prisma.AuthorGetPayload<object>;

function toDomain(row: AuthorRow): Result<Author> {
  return Author.tryCreate({
    id: row.id,
    name: row.name,
    source: {
      provider: row.sourceProvider,
      externalId: row.sourceExternalId,
    },
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

@Injectable()
export class AuthorPrisma implements AuthorRepository {
  constructor(private readonly prisma: PrismaService) {}

  private clientOf(tx?: TransactionContext): Prisma.TransactionClient {
    return (
      (tx as PrismaTransactionContext | undefined)?.client ?? this.prisma.client
    );
  }

  async create(author: Author, tx?: TransactionContext): Promise<Result<void>> {
    return Result.tryAsync(async () => {
      await this.clientOf(tx).author.create({
        data: {
          id: author.id,
          name: author.name,
          normalizedName: author.normalizedName,
          sourceProvider: author.source.provider,
          sourceExternalId: author.source.externalId ?? null,
          createdAt: author.createdAt,
          updatedAt: author.updatedAt,
        },
      });
    });
  }

  async findByNormalizedNames(names: string[]): Promise<Result<Author[]>> {
    return Result.tryAsync(async () => {
      const rows = await this.prisma.client.author.findMany({
        where: { normalizedName: { in: names } },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      });
      const combined = Result.combine(rows.map(toDomain));
      return combined.isFailure
        ? Result.fail<Author[]>(combined.errors)
        : Result.ok([...combined.instance]);
    });
  }
}
