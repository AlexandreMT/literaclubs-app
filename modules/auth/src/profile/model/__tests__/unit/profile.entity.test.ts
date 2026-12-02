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
});
