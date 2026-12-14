import { CatalogTextNormalizer } from '../../../../record';
import { Genre, GenreProps } from '../../genre.entity';

describe('Genre', () => {
  const valid: GenreProps = {
    key: 'brazilian-literature',
    parentGenreId: null,
    active: true,
    sortOrder: 0,
    translations: [{ locale: 'pt-BR', name: 'Literatura brasileira' }],
  };

  test('accepts a valid genre and reads names by locale', () => {
    const result = Genre.tryCreate(valid);
    expect(result.isFailure).toBe(false);
    expect(result.instance.nameIn('pt-BR')).toBe('Literatura brasileira');
    expect(result.instance.nameIn('en')).toBeNull();
  });

  test.each(['Brazilian Literature', '-x', 'a'.repeat(61)])('key %j fails with GENRE_KEY_INVALID', (key) =>
    expect(Genre.tryCreate({ ...valid, key }).errors).toEqual(['GENRE_KEY_INVALID']),
  );

  test('no translation fails with GENRE_TRANSLATION_REQUIRED', () =>
    expect(Genre.tryCreate({ ...valid, translations: [] }).errors).toEqual(['GENRE_TRANSLATION_REQUIRED']));

  test('two translations in one locale fail with GENRE_TRANSLATION_DUPLICATE', () =>
    expect(
      Genre.tryCreate({
        ...valid,
        translations: [
          { locale: 'pt-BR', name: 'A' },
          { locale: 'pt-BR', name: 'B' },
        ],
      }).errors,
    ).toEqual(['GENRE_TRANSLATION_DUPLICATE']));

  test('an 81-character name fails with GENRE_NAME_TOO_LONG', () =>
    expect(Genre.tryCreate({ ...valid, translations: [{ locale: 'pt-BR', name: 'a'.repeat(81) }] }).errors).toEqual([
      'GENRE_NAME_TOO_LONG',
    ]));

  test('a blank name fails with GENRE_NAME_TOO_SHORT', () =>
    expect(Genre.tryCreate({ ...valid, translations: [{ locale: 'pt-BR', name: '  ' }] }).errors).toEqual([
      'GENRE_NAME_TOO_SHORT',
    ]));

  test('a genre cannot be its own parent', () =>
    expect(
      Genre.tryCreate({
        ...valid,
        id: '11111111-1111-4111-8111-111111111111',
        parentGenreId: '11111111-1111-4111-8111-111111111111',
      }).errors,
    ).toEqual(['GENRE_PARENT_INVALID']));

  test.each([-1, 1.5])('sort order %p fails with GENRE_SORT_ORDER_INVALID', (sortOrder) =>
    expect(Genre.tryCreate({ ...valid, sortOrder }).errors).toEqual(['GENRE_SORT_ORDER_INVALID']),
  );

  test('normalizedNameIn matches the catalog title normalizer', () => {
    const genre = Genre.tryCreate({
      ...valid,
      translations: [{ locale: 'pt-BR', name: 'Ficção científica' }],
    }).instance;
    expect(genre.normalizedNameIn('pt-BR')).toBe(CatalogTextNormalizer.title('Ficção científica'));
    expect(genre.normalizedNameIn('en')).toBeNull();
  });
});
