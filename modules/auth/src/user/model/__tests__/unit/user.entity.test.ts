import { User } from '../../user.entity';

const USER_ID = '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30';

describe('User', () => {
  test('stores the trimmed name and the lowercased email', () => {
    const user = User.tryCreate({ id: USER_ID, name: '  Ana Souza ', email: ' Ana.Souza@Exemplo.COM ' });
    expect(user.isOk).toBe(true);
    expect(user.instance.name).toBe('Ana Souza');
    expect(user.instance.email).toBe('ana.souza@exemplo.com');
    expect(user.instance.avatarUrl).toBeUndefined();
  });

  test('keeps a valid avatarUrl', () => {
    expect(
      User.create({ id: USER_ID, name: 'Ana Souza', email: 'ana@exemplo.com', avatarUrl: 'https://img.exemplo.com/a.png' })
        .avatarUrl,
    ).toBe('https://img.exemplo.com/a.png');
  });

  test.each([
    [{ name: 'Ana' }, 'MUST_HAVE_FIRST_AND_LAST_NAME'],
    [{ name: 'An' }, 'NAME_TOO_SHORT'],
    [{ email: 'ana@' }, 'INVALID_EMAIL'],
    [{ avatarUrl: 'ftp://exemplo.com/a.png' }, 'INVALID_URL'],
    [{ id: 'not-a-uuid' }, 'INVALID_ID'],
  ])('rejects %o with %s', (override, code) => {
    const result = User.tryCreate({ id: USER_ID, name: 'Ana Souza', email: 'ana@exemplo.com', ...override });
    expect(result.errors).toContain(code);
  });
});
