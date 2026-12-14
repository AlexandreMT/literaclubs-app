import { Result } from '@literaclubs/shared';
import type { GenreDTO, GenresByIdsQuery } from '@literaclubs/catalog';

/** Knows the genres in `genres`; leaves unknown ids out, in the order asked. */
export class FakeGenresByIdsQuery implements GenresByIdsQuery {
  genres: GenreDTO[] = [];
  readonly calls: { ids: string[]; locale: string }[] = [];

  async execute(ids: string[], locale: string): Promise<Result<GenreDTO[]>> {
    this.calls.push({ ids: [...ids], locale });
    return Result.ok(
      ids.map((id) => this.genres.find((genre) => genre.id === id)).filter((genre) => genre !== undefined),
    );
  }
}
