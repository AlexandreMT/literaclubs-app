import { Injectable } from '@nestjs/common';
import {
  CatalogTextNormalizer,
  GENRE_DEFAULT_LOCALE,
  type GenreDTO,
  type GenresByIdsQuery,
  type SearchGenresQuery,
} from '@literaclubs/catalog';
import { DEFAULT_APP_LOCALE, Result } from '@literaclubs/shared';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../db/prisma.service';

type SearchInput = Parameters<SearchGenresQuery['execute']>[0];

/** Escapes the LIKE wildcards so the typed text is matched literally. */
const likeLiteral = (text: string): string =>
  text.replace(/[\\%_]/g, (char) => `\\${char}`);

@Injectable()
export class SearchGenresPrisma implements SearchGenresQuery {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Active genres whose resolved name (priority: requested locale -> DEFAULT_APP_LOCALE -> GENRE_DEFAULT_LOCALE)
   * contains the query: names starting with it first, then sortOrder, then name.
   */
  async execute(input: SearchInput): Promise<Result<GenreDTO[]>> {
    return Result.tryAsync(async () => {
      const query = CatalogTextNormalizer.title(input.query);
      const contains = `%${likeLiteral(query)}%`;
      const startsWith = `${likeLiteral(query)}%`;
      const rows = await this.prisma.client.$queryRaw<GenreDTO[]>(
        Prisma.sql`SELECT g.id, g.key, COALESCE(t_req.name, t_def.name, t_gen.name) AS name
          FROM genre g
          LEFT JOIN genre_translation t_req ON t_req.genre_id = g.id AND t_req.locale = ${input.locale}
          LEFT JOIN genre_translation t_def ON t_def.genre_id = g.id AND t_def.locale = ${DEFAULT_APP_LOCALE}
          LEFT JOIN genre_translation t_gen ON t_gen.genre_id = g.id AND t_gen.locale = ${GENRE_DEFAULT_LOCALE}
          WHERE g.active = true
            AND COALESCE(t_req.normalized_name, t_def.normalized_name, t_gen.normalized_name) IS NOT NULL
            AND COALESCE(t_req.normalized_name, t_def.normalized_name, t_gen.normalized_name) LIKE ${contains}
          ORDER BY (CASE WHEN COALESCE(t_req.normalized_name, t_def.normalized_name, t_gen.normalized_name) LIKE ${startsWith} THEN 0 ELSE 1 END),
            g.sort_order,
            COALESCE(t_req.name, t_def.name, t_gen.name),
            g.id
          LIMIT ${input.limit}`,
      );
      return rows.map(({ id, key, name }) => ({ id, key, name }));
    });
  }
}

@Injectable()
export class GenresByIdsPrisma implements GenresByIdsQuery {
  constructor(private readonly prisma: PrismaService) {}

  /** Active genres only with locale fallback (`locale` -> `en` -> `pt-BR`); unknown ids are left out and order matches `ids`. */
  async execute(ids: string[], locale: string): Promise<Result<GenreDTO[]>> {
    return Result.tryAsync(async () => {
      if (ids.length === 0) return [];
      const fallbackOrder = [
        ...new Set([locale, DEFAULT_APP_LOCALE, GENRE_DEFAULT_LOCALE]),
      ];
      const rows = await this.prisma.client.genreTranslation.findMany({
        where: {
          genreId: { in: ids },
          locale: { in: fallbackOrder },
          genre: { active: true },
        },
        select: {
          locale: true,
          name: true,
          genre: { select: { id: true, key: true } },
        },
      });
      const priority = new Map(
        fallbackOrder.map((code, index) => [code, index]),
      );
      const byId = new Map<string, { dto: GenreDTO; rank: number }>();
      for (const row of rows) {
        const rank = priority.get(row.locale) ?? Number.MAX_SAFE_INTEGER;
        const current = byId.get(row.genre.id);
        if (current === undefined || rank < current.rank) {
          byId.set(row.genre.id, {
            dto: { id: row.genre.id, key: row.genre.key, name: row.name },
            rank,
          });
        }
      }
      return ids.flatMap((id) => {
        const entry = byId.get(id);
        return entry === undefined ? [] : [entry.dto];
      });
    });
  }
}
