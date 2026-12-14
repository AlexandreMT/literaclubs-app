import { Result } from '@literaclubs/shared';
import type { GenreDTO, SearchGenresQuery } from '../../..';

type SearchInput = Parameters<SearchGenresQuery['execute']>[0];

export class FakeSearchGenresQuery implements SearchGenresQuery {
  genres: GenreDTO[] = [];
  readonly calls: SearchInput[] = [];

  async execute(input: SearchInput): Promise<Result<GenreDTO[]>> {
    this.calls.push(input);
    return Result.ok(this.genres);
  }
}
