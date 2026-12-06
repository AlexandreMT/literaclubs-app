import { HashPassword } from '@literaclubs/account';
import { BcryptPasswordCrypto } from '../../bcrypt-password-crypto.provider';

describe('BcryptPasswordCrypto', () => {
  const crypto = new BcryptPasswordCrypto();

  test('hashes into a bcrypt hash of cost 10 that matches only the same password', async () => {
    const hash = (await crypto.hash('#Senha123')).instance;
    expect(HashPassword.tryCreate(hash).isOk).toBe(true);
    expect(hash.startsWith('$2b$10$')).toBe(true);
    expect((await crypto.compare('#Senha123', hash)).instance).toBe(true);
    expect((await crypto.compare('#Senha124', hash)).instance).toBe(false);
  });
});
