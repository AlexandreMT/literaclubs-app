import { SearchGenres } from '../../search-genres.use-case';
import { FakeSearchGenresQuery } from '../mock/fake-search-genres.query';

describe('SearchGenres', () => {
  function setup() {
    const query = new FakeSearchGenresQuery();
    return { query, useCase: new SearchGenres(query) };
  }

  test('defaults to an empty query, limit 10 and pt-BR', async () => {
    const { query, useCase } = setup();
    expect((await useCase.execute({})).isFailure).toBe(false);
    expect(query.calls).toEqual([{ query: '', limit: 10, locale: 'pt-BR' }]);
  });

  test('trims the query', async () => {
    const { query, useCase } = setup();
    await useCase.execute({ query: ' rom ' });
    expect(query.calls[0]?.query).toBe('rom');
  });

  test.each([0, 21, 2.5])('limit %p fails with GENRE_SEARCH_LIMIT_INVALID', async (limit) => {
    const { query, useCase } = setup();
    expect((await useCase.execute({ limit })).errors).toEqual(['GENRE_SEARCH_LIMIT_INVALID']);
    expect(query.calls).toHaveLength(0);
  });

  test('an 81-character query fails with GENRE_SEARCH_QUERY_TOO_LONG', async () => {
    const { useCase } = setup();
    expect((await useCase.execute({ query: 'a'.repeat(81) })).errors).toEqual(['GENRE_SEARCH_QUERY_TOO_LONG']);
  });
});
