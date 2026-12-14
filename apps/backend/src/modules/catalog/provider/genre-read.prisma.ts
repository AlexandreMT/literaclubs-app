import { Injectable } from '@nestjs/common';
import {
  CatalogTextNormalizer,
  type GenreDTO,
  type GenresByIdsQuery,
  type SearchGenresQuery,
} from '@literaclubs/catalog';
import { Result } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../db/prisma.service';

type SearchInput = Parameters<SearchGenresQuery['execute']>[0];

/** Escapes the LIKE wildcards so the typed text is matched literally. */
const likeLiteral = (text: string): string =>
  text.replace(/[\\%_]/g, (char) => `\\${char}`);

@Injectable()
export class SearchGenresPrisma implements SearchGenresQuery {
  constructor(private readonly prisma: PrismaService) {}

  /** Active genres whose normalized name in the locale contains the query: names starting with it first, then sortOrder, then name. The text goes to the database as a bound parameter. */
  async execute(input: SearchInput): Promise<Result<GenreDTO[]>> {
    return Result.tryAsync(async () => {
      const query = CatalogTextNormalizer.title(input.query);
      const contains = `%${likeLiteral(query)}%`;
      const startsWith = `${likeLiteral(query)}%`;
      const rows = await this.prisma.client.$queryRaw<GenreDTO[]>(
        Prisma.sql`SELECT g.id, g.key, t.name
          FROM genre g
          JOIN genre_translation t ON t.genre_id = g.id AND t.locale = ${input.locale}
          WHERE g.active = true AND t.normalized_name LIKE ${contains}
          ORDER BY (CASE WHEN t.normalized_name LIKE ${startsWith} THEN 0 ELSE 1 END),
            g.sort_order, t.name, g.id
          LIMIT ${input.limit}`,
      );
      return rows.map(({ id, key, name }) => ({ id, key, name }));
    });
  }
}

@Injectable()
export class GenresByIdsPrisma implements GenresByIdsQuery {
  constructor(private readonly prisma: PrismaService) {}

  /** Active genres only; unknown ids are left out and the answer keeps the order of `ids`. */
  async execute(ids: string[], locale: string): Promise<Result<GenreDTO[]>> {
    return Result.tryAsync(async () => {
      if (ids.length === 0) return [];
      const rows = await this.prisma.client.genreTranslation.findMany({
        where: { genreId: { in: ids }, locale, genre: { active: true } },
        select: { name: true, genre: { select: { id: true, key: true } } },
      });
      const byId = new Map(
        rows.map((row) => [
          row.genre.id,
          { id: row.genre.id, key: row.genre.key, name: row.name },
        ]),
      );
      return ids.flatMap((id) => {
        const genre = byId.get(id);
        return genre === undefined ? [] : [genre];
      });
    });
  }
}
