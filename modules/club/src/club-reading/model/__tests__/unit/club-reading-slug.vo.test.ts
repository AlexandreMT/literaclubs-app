import { ClubReadingSlug, ClubSlug } from '../../../../index';

describe('ClubReadingSlug.fromTitle', () => {
  test.each([
    ['Memórias Póstumas de Brás Cubas', 'memorias-postumas-de-bras-cubas'],
    ['読書', 'reading'],
    ['!!', 'reading'],
    ['Oi', 'reading'],
    ['', 'reading'],
  ])('%j becomes %j', (title, expected) => {
    expect(ClubReadingSlug.fromTitle(title)).toBe(expected);
  });
});

describe('ClubReadingSlug.candidates', () => {
  test('a free base comes first, then the numbered ones up to 99', () => {
    const candidates = ClubReadingSlug.candidates('memorias-postumas');
    expect(candidates.slice(0, 2)).toEqual(['memorias-postumas', 'memorias-postumas-2']);
    expect(candidates[candidates.length - 1]).toBe('memorias-postumas-99');
    expect(candidates).toHaveLength(99);
  });

  test.each(['current', 'new', 'readings'])('the reserved %j is left out, its numbered forms are not', (reserved) => {
    const candidates = ClubReadingSlug.candidates(reserved);
    expect(candidates[0]).toBe(`${reserved}-2`);
    expect(candidates).not.toContain(reserved);
  });

  test.each(['Current', 'New', 'Readings', '読書', '!!'])('the title %j never yields a reserved address', (title) => {
    const candidates = ClubReadingSlug.candidates(ClubReadingSlug.fromTitle(title));
    for (const reserved of ['current', 'new', 'readings']) {
      expect(candidates).not.toContain(reserved);
    }
    expect(candidates[0]).not.toBe('');
  });

  test('every candidate fits in 60 characters and is a valid slug', () => {
    const base = ClubSlug.normalize('abcdefghi '.repeat(9));
    for (const candidate of ClubReadingSlug.candidates(base)) {
      expect(candidate.length).toBeLessThanOrEqual(60);
      expect(ClubSlug.tryCreate(candidate).isOk).toBe(true);
    }
    expect(ClubReadingSlug.candidates(base)[98]).toMatch(/-99$/);
  });
});

describe('ClubSlug.normalize', () => {
  test('keeps an empty result instead of falling back', () => {
    expect(ClubSlug.normalize('読書')).toBe('');
    expect(ClubSlug.fromName('読書')).toBe('club');
  });
});
