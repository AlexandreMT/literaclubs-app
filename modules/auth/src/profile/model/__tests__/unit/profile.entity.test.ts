import { Profile } from '../../profile.entity';

const USER_ID = '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30';

describe('Profile', () => {
  test('stores the trimmed name', () => {
    const p = Profile.tryCreate({ id: USER_ID, name: '  Ana Souza ' });
    expect(p.isOk).toBe(true);
    expect(p.instance.name).toBe('Ana Souza');
    expect(p.instance.avatarUrl).toBeUndefined();
  });

  test('keeps a valid avatarUrl', () => {
    expect(
      Profile.create({ id: USER_ID, name: 'Ana Souza', avatarUrl: 'https://img.exemplo.com/a.png' }).avatarUrl,
    ).toBe('https://img.exemplo.com/a.png');
  });

  test.each([
    [{ name: 'Ana' }, 'MUST_HAVE_FIRST_AND_LAST_NAME'],
    [{ name: 'An' }, 'NAME_TOO_SHORT'],
    [{ avatarUrl: 'ftp://exemplo.com/a.png' }, 'INVALID_URL'],
    [{ id: 'not-a-uuid' }, 'INVALID_ID'],
  ])('rejects %o with %s', (override, code) => {
    expect(Profile.tryCreate({ id: USER_ID, name: 'Ana Souza', ...override }).errors).toContain(code);
  });

  describe('describe', () => {
    const profile = Profile.create({ id: USER_ID, name: 'Ana Souza' });

    test('trims the bio and clears it when empty or null', () => {
      expect(profile.describe({ name: 'Helena Duarte', bio: '  Leio de manhã.  ' }).instance.bio).toBe(
        'Leio de manhã.',
      );
      expect(profile.describe({ name: 'Helena Duarte', bio: '   ' }).instance.bio).toBeUndefined();
      expect(profile.describe({ name: 'Helena Duarte', bio: null }).instance.bio).toBeUndefined();
    });

    test('a 301-char bio fails BIO_TOO_LONG and 300 passes', () => {
      expect(profile.describe({ name: 'Helena Duarte', bio: 'x'.repeat(301) }).errors).toContain('BIO_TOO_LONG');
      expect(profile.describe({ name: 'Helena Duarte', bio: 'x'.repeat(300) }).isOk).toBe(true);
    });

    test('validates the name with PersonName', () => {
      expect(profile.describe({ name: 'Ana', bio: null }).errors).toContain('MUST_HAVE_FIRST_AND_LAST_NAME');
    });

    test('keeps the location fields', () => {
      const located = profile.relocate({ countryCode: 'BR', city: 'Recife', languages: ['pt'] }).instance;
      const described = located.describe({ name: 'Helena Duarte', bio: 'Oi' }).instance;
      expect([described.countryCode, described.city, described.languages]).toEqual(['BR', 'Recife', ['pt']]);
    });
  });

  describe('relocate', () => {
    const profile = Profile.create({ id: USER_ID, name: 'Ana Souza', bio: 'Oi' });
    const ELEVEN_CODES = ['pt', 'en', 'es', 'fr', 'de', 'it', 'ja', 'zh', 'ru', 'ar', 'ko'];

    test('normalizes, deduplicates and keeps order', () => {
      const r = profile.relocate({
        countryCode: 'br',
        city: ' Belo Horizonte ',
        languages: ['PT', 'es', 'pt'],
      }).instance;
      expect([r.countryCode, r.city, r.languages]).toEqual(['BR', 'Belo Horizonte', ['pt', 'es']]);
      expect(r.bio).toBe('Oi');
    });

    test('clears empty country and city', () => {
      const r = profile.relocate({ countryCode: '', city: '  ', languages: [] }).instance;
      expect([r.countryCode, r.city, r.languages]).toEqual([undefined, undefined, []]);
    });

    test('a profile without languages answers an empty list', () => {
      expect(profile.languages).toEqual([]);
    });

    test('accepts ten languages', () => {
      expect(profile.relocate({ countryCode: null, city: null, languages: ELEVEN_CODES.slice(0, 10) }).isOk).toBe(true);
    });

    test.each([
      [{ countryCode: 'XX', city: null, languages: [] }, 'INVALID_COUNTRY_CODE'],
      [{ countryCode: null, city: 'x'.repeat(101), languages: [] }, 'CITY_TOO_LONG'],
      [{ countryCode: null, city: null, languages: ['zz'] }, 'INVALID_LANGUAGE_CODE'],
      [{ countryCode: null, city: null, languages: ELEVEN_CODES }, 'TOO_MANY_LANGUAGES'],
      [{ countryCode: null, city: null, languages: 'pt' as unknown as string[] }, 'INVALID_LANGUAGE_CODE'],
    ])('%o fails with %s', (location, code) => {
      expect(profile.relocate(location).errors).toContain(code);
    });
  });

  describe('omitted optional fields', () => {
    const full = () =>
      Profile.create({
        id: USER_ID,
        name: 'Ana Souza',
        bio: 'Leitora.',
        countryCode: 'PT',
        city: 'Porto',
        languages: ['pt'],
      });

    test('describe without a bio keeps the current one; null clears it', () => {
      expect(full().describe({ name: 'Helena Duarte' }).instance.bio).toBe('Leitora.');
      expect(full().describe({ name: 'Helena Duarte', bio: null }).instance.bio).toBeUndefined();
    });

    test('relocate keeps every omitted field; null and [] clear', () => {
      const kept = full().relocate({}).instance;
      expect([kept.countryCode, kept.city, kept.languages]).toEqual(['PT', 'Porto', ['pt']]);
      const onlyCity = full().relocate({ city: 'Lisboa' }).instance;
      expect([onlyCity.countryCode, onlyCity.city, onlyCity.languages]).toEqual(['PT', 'Lisboa', ['pt']]);
      const cleared = full().relocate({ countryCode: null, city: null, languages: [] }).instance;
      expect([cleared.countryCode, cleared.city, cleared.languages]).toEqual([undefined, undefined, []]);
    });

    test('a non-string bio, city or name fails with a named code', () => {
      expect(full().describe({ name: 'Helena Duarte', bio: 5 as unknown as string }).errors).toEqual(['BIO_TOO_SHORT']);
      expect(full().relocate({ city: 5 as unknown as string }).errors).toEqual(['CITY_TOO_SHORT']);
      expect(full().describe({ name: undefined as unknown as string }).errors).toEqual(['NAME_TOO_SHORT']);
    });
  });
});
