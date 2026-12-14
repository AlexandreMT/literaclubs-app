import { ClubErrors, ClubSlug } from '../../../../index';

describe('ClubSlug.fromName', () => {
  test.each([
    ['Sertões e Veredas', 'sertoes-e-veredas'],
    ['  Clube   do Livro!! ', 'clube-do-livro'],
    ['Oi', 'club'],
    ['读书会', 'club'],
    ['📚📚', 'club'],
    ['', 'club'],
  ])('%j becomes %j', (name, expected) => {
    expect(ClubSlug.fromName(name)).toBe(expected);
  });

  test('a very long name is cut to 60 characters without a trailing hyphen', () => {
    const name = `${'abcdefghi '.repeat(9)}`;
    expect(name.length).toBeGreaterThanOrEqual(90);
    const slug = ClubSlug.fromName(name);
    expect(slug.length).toBeLessThanOrEqual(60);
    expect(slug.endsWith('-')).toBe(false);
    expect(ClubSlug.tryCreate(slug).isFailure).toBe(false);
  });
});

describe('ClubSlug.tryCreate', () => {
  test.each(['ab', 'Abc', 'a--b', '-abc', 'abc-', 'a b c', 'a'.repeat(61)])('%j fails CLUB_SLUG_INVALID', (value) => {
    const result = ClubSlug.tryCreate(value);
    expect(result.isFailure).toBe(true);
    expect(result.errors).toEqual([ClubErrors.CLUB_SLUG_INVALID]);
  });

  test.each(['abc', 'clube-do-livro', 'a1-b2', 'a'.repeat(60)])('%j is accepted', (value) => {
    const result = ClubSlug.tryCreate(value);
    expect(result.isFailure).toBe(false);
    expect(result.instance.value).toBe(value);
  });
});

describe('ClubSlug.isReserved', () => {
  test.each(['new', 'drafts', 'slug-availability', 'edit', 'search', 'map'])('%j is reserved', (slug) => {
    expect(ClubSlug.isReserved(slug)).toBe(true);
  });

  test('an ordinary slug is not reserved', () => {
    expect(ClubSlug.isReserved('clube-do-livro')).toBe(false);
  });
});
