import { Result, UseCase } from '@literaclubs/shared';
import { CatalogErrors } from '../../catalog.errors';
import {
  GENRE_DEFAULT_LOCALE,
  GENRE_SEARCH_DEFAULT_LIMIT,
  GENRE_SEARCH_MAX_LIMIT,
  GENRE_SEARCH_QUERY_MAX_LENGTH,
} from '../../catalog.constant';
import { GenreDTO } from '../dto';
import { SearchGenresQuery } from '../provider';

export interface SearchGenresInput {
  query?: string;
  limit?: number;
  locale?: string;
}

export type SearchGenresOutput = GenreDTO[];

/** Lists genres for the club genre picker; an empty query lists the first ones in display order. */
export class SearchGenres implements UseCase<SearchGenresInput, SearchGenresOutput> {
  constructor(private readonly genres: SearchGenresQuery) {}

  async execute(input: SearchGenresInput): Promise<Result<SearchGenresOutput>> {
    const query = (input.query ?? '').trim();
    const limit = input.limit ?? GENRE_SEARCH_DEFAULT_LIMIT;
    const locale = input.locale?.trim() || GENRE_DEFAULT_LOCALE;

    if (!Number.isInteger(limit) || limit < 1 || limit > GENRE_SEARCH_MAX_LIMIT) {
      return Result.fail(CatalogErrors.GENRE_SEARCH_LIMIT_INVALID);
    }
    if (query.length > GENRE_SEARCH_QUERY_MAX_LENGTH) return Result.fail(CatalogErrors.GENRE_SEARCH_QUERY_TOO_LONG);

    return this.genres.execute({ query, limit, locale });
  }
}
