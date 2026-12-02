import { Password } from '../../password.entity';

const PASSWORD_ID = 'a3c1e0b2-4d5f-4e6a-8b7c-9d0e1f2a3b4c';
const USER_ID = '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30';
const BCRYPT_HASH = '$2b$10$' + 'a'.repeat(53);

describe('Password', () => {
  test('holds its own id, the user id and the hash', () => {
    const p = Password.create({ id: PASSWORD_ID, userId: USER_ID, value: BCRYPT_HASH });
    expect([p.id, p.userId, p.value]).toEqual([PASSWORD_ID, USER_ID, BCRYPT_HASH]);
  });

  test('rejects an invalid userId', () => {
    expect(Password.tryCreate({ id: PASSWORD_ID, userId: 'x', value: BCRYPT_HASH }).errors).toContain('INVALID_ID');
  });

  test('rejects a value that is not a bcrypt hash', () => {
    expect(Password.tryCreate({ id: PASSWORD_ID, userId: USER_ID, value: '#Senha123' }).errors).toContain(
      'INVALID_HASH_PASSWORD',
    );
  });
});
