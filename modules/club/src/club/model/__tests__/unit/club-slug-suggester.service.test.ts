import { ClubSlugSuggester } from '../../../../index';

describe('ClubSlugSuggester.candidates', () => {
  test('puts the city candidate first, then numbered ones', () => {
    const result = ClubSlugSuggester.candidates('clube-do-livro', 'Belo Horizonte, MG');
    expect(result[0]).toBe('clube-do-livro-belo-horizonte-mg');
    expect(result[1]).toBe('clube-do-livro-2');
    expect(result[2]).toBe('clube-do-livro-3');
  });

  test('without a city it starts at -2', () => {
    expect(ClubSlugSuggester.candidates('clube-do-livro', null)[0]).toBe('clube-do-livro-2');
  });

  test('a city with no slug of its own gives no city candidate', () => {
    expect(ClubSlugSuggester.candidates('clube-do-livro', '读书会')[0]).toBe('clube-do-livro-2');
  });

  test('has at most 99 entries', () => {
    expect(ClubSlugSuggester.candidates('clube-do-livro', 'Recife').length).toBeLessThanOrEqual(99);
    expect(ClubSlugSuggester.candidates('clube-do-livro', null)).toHaveLength(98);
  });

  test('a 60-character base is cut so every suffix survives within 60 characters', () => {
    const base = 'a'.repeat(60);
    const result = ClubSlugSuggester.candidates(base, 'Recife');
    expect(result.length).toBeGreaterThan(0);
    for (const candidate of result) {
      expect(candidate.length).toBeLessThanOrEqual(60);
    }
    expect(result[0]?.endsWith('-recife')).toBe(true);
    expect(result.at(-1)!.endsWith('-99')).toBe(true);
    expect(result).toContain(`${'a'.repeat(58)}-2`);
  });

  test('leaves reserved candidates out', () => {
    const result = ClubSlugSuggester.candidates('slug', 'availability');
    expect(result).not.toContain('slug-availability');
    expect(result[0]).toBe('slug-2');
  });
});
