import { Result } from '@literaclubs/shared';
import { GenreDTO } from '../dto/genre.dto';

// Reads genre and genre_translation: active genres only, unknown ids left out, in the order of `ids`.
export interface GenresByIdsQuery {
  execute(ids: string[], locale: string): Promise<Result<GenreDTO[]>>;
}
