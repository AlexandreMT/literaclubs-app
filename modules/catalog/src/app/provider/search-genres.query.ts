import { Result } from '@literaclubs/shared';
import { GenreDTO } from '../dto/genre.dto';

// Reads genre and genre_translation: active genres whose normalized name in `locale` contains the normalized `query`.
// An empty query returns the first `limit` by sortOrder; order: names starting with the query, then sortOrder, then name.
export interface SearchGenresQuery {
  execute(input: { query: string; limit: number; locale: string }): Promise<Result<GenreDTO[]>>;
}
