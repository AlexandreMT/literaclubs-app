import { Password } from '../../../../password';
import { VerifyCurrentPassword } from '../../verify-current-password.use-case';
import { FakePasswordCrypto } from '../mock/fake-password-crypto.provider';
import { InMemoryPasswordRepository } from '../mock/in-memory-password.repository';

const USER_ID = '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30';

describe('VerifyCurrentPassword', () => {
  let crypto: FakePasswordCrypto;
  let useCase: VerifyCurrentPassword;
  let hash: string;

  beforeEach(async () => {
    const passwords = new InMemoryPasswordRepository();
    crypto = new FakePasswordCrypto();
    hash = (await crypto.hash('#Senha123')).instance;
    await passwords.create(
      Password.create({ id: '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed', userId: USER_ID, value: hash }),
    );
    crypto.hashCalls = 0;
    useCase = new VerifyCurrentPassword(passwords, crypto);
  });

  test('answers the current hash for the right password', async () => {
    const result = await useCase.execute({ userId: USER_ID, candidate: '#Senha123' });
    expect(result.instance).toBe(hash);
  });

  test.each(['wrong', '', undefined, 42])(
    'candidate %p fails INVALID_CURRENT_PASSWORD, with one compare',
    async (candidate) => {
      const result = await useCase.execute({ userId: USER_ID, candidate });
      expect(result.errors).toContain('INVALID_CURRENT_PASSWORD');
      expect(crypto.compareCalls).toBe(1);
    },
  );

  test('an account without a password fails ACCOUNT_NOT_FOUND', async () => {
    const result = await useCase.execute({ userId: '3f1c8d2e-5a6b-4c7d-9e0f-1a2b3c4d5e6f', candidate: 'x' });
    expect(result.errors).toContain('ACCOUNT_NOT_FOUND');
  });
});
