import { User } from '../../user.entity';

const USER_ID = '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30';

describe('User', () => {
  test('stores the lowercased, trimmed email', () => {
    const user = User.tryCreate({ id: USER_ID, email: ' Ana.Souza@Exemplo.COM ' });
    expect(user.isOk).toBe(true);
    expect(user.instance.id).toBe(USER_ID);
    expect(user.instance.email).toBe('ana.souza@exemplo.com');
  });

  test.each([
    [{ email: 'ana@' }, 'INVALID_EMAIL'],
    [{ id: 'not-a-uuid' }, 'INVALID_ID'],
  ])('rejects %o with %s', (override, code) => {
    const result = User.tryCreate({ id: USER_ID, email: 'ana@exemplo.com', ...override });
    expect(result.errors).toContain(code);
  });
});
