import { Author } from '../../author.entity';

describe('Author', () => {
  const source = { provider: 'open_library' };
  const withExternalId = { provider: 'open_library', externalId: 'OL1A' };

  test('a blank name fails with AUTHOR_NAME_TOO_SHORT', () =>
    expect(Author.tryCreate({ name: '  ', source: withExternalId }).errors).toEqual(['AUTHOR_NAME_TOO_SHORT']));

  test('a name with no letters or digits fails with AUTHOR_NAME_TOO_SHORT', () =>
    expect(Author.tryCreate({ name: '???', source: withExternalId }).errors).toEqual(['AUTHOR_NAME_TOO_SHORT']));

  test('a non-Latin name keeps a normalized name', () =>
    expect(Author.tryCreate({ name: 'Фёдор Достоевский', source: withExternalId }).instance.normalizedName).toBe(
      'федор достоевскии',
    ));

  test('a 201-character name fails with AUTHOR_NAME_TOO_LONG', () =>
    expect(Author.tryCreate({ name: 'a'.repeat(201), source: withExternalId }).errors).toEqual([
      'AUTHOR_NAME_TOO_LONG',
    ]));

  test('an external source without its id fails', () =>
    expect(Author.tryCreate({ name: 'Machado de Assis', source }).errors).toEqual(['RECORD_SOURCE_INVALID']));

  test('derives the normalized name and trims the name', () => {
    const author = Author.tryCreate({ name: '  Assis, Machado de ', source: withExternalId }).instance;
    expect(author.name).toBe('Assis, Machado de');
    expect(author.normalizedName).toBe('machado de assis');
    expect(author.source).toEqual(withExternalId);
  });

  test('a manual author has no external id', () =>
    expect(Author.tryCreate({ name: 'Ana', source: { provider: 'manual' } }).instance.source).toEqual({
      provider: 'manual',
    }));
});
