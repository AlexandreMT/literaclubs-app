import { Password } from '../../password.entity';

const USER_ID = '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30';
const BCRYPT_HASH = '$2b$10$' + 'a'.repeat(53);

describe('Password', () => {
  test('holds the id and the hash', () => {
    const password = Password.create({ id: USER_ID, value: BCRYPT_HASH });
    expect(password.id).toBe(USER_ID);
    expect(password.value).toBe(BCRYPT_HASH);
  });

  test('rejects a value that is not a bcrypt hash', () => {
    expect(Password.tryCreate({ id: USER_ID, value: '#Senha123' }).errors).toContain('INVALID_HASH_PASSWORD');
  });
});
