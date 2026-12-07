import { CatalogTextNormalizer } from '../../catalog-text-normalizer.service';

describe('CatalogTextNormalizer', () => {
  test.each([
    ['O Alienista', 'alienista'],
    ['Grande Sertão: Veredas', 'grande sertao veredas'],
    ['The Hobbit', 'hobbit'],
    ['Úrsula', 'ursula'],
    ['A Hora da Estrela', 'hora da estrela'],
    ['Um Defeito de Cor', 'defeito de cor'],
    ['A', 'a'],
    ['Memórias Póstumas de Brás Cubas', 'memorias postumas de bras cubas'],
    ['100% _verdade_', '100 verdade'],
    ['三体', '三体'],
    ['???', ''],
  ])('title(%s) = %s', (input, expected) => expect(CatalogTextNormalizer.title(input)).toBe(expected));

  test.each([
    ['Assis, Machado de', 'machado de assis'],
    ['Machado de Assis', 'machado de assis'],
    ['J. R. R. Tolkien', 'j r r tolkien'],
    ['João Guimarães Rosa', 'joao guimaraes rosa'],
    ['Silva, João, Jr.', 'silva joao jr'],
    ['Фёдор Достоевский', 'федор достоевскии'],
    ['Достоевский, Фёдор', 'федор достоевскии'],
  ])('personName(%s) = %s', (input, expected) => expect(CatalogTextNormalizer.personName(input)).toBe(expected));
});
