import { Result } from '@literaclubs/shared';
import { Password } from '../../../../password';
import { CreateUser } from '../../create-user.use-case';
import { SignIn, SignInErrors, SignInInput } from '../../sign-in.use-case';
import { FakePasswordCrypto } from '../mock/fake-password-crypto.provider';
import { InMemoryPasswordRepository } from '../mock/in-memory-password.repository';
import { InMemoryProfileRepository } from '../mock/in-memory-profile.repository';
import { InMemoryTransactionManager } from '../mock/in-memory-transaction.manager';
import { InMemoryUserRepository } from '../mock/in-memory-user.repository';

const INPUT = {
  id: '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30',
  name: 'Ana Souza',
  email: 'ana.souza@exemplo.com',
  password: '#Senha123',
};

describe('SignIn', () => {
  let users: InMemoryUserRepository;
  let passwords: InMemoryPasswordRepository;
  let profiles: InMemoryProfileRepository;
  let crypto: FakePasswordCrypto;
  let signIn: SignIn;

  beforeEach(async () => {
    users = new InMemoryUserRepository();
    passwords = new InMemoryPasswordRepository();
    profiles = new InMemoryProfileRepository();
    crypto = new FakePasswordCrypto();
    const tx = new InMemoryTransactionManager([users, passwords, profiles]);
    const created = await new CreateUser(users, passwords, profiles, crypto, tx).execute(INPUT);
    expect(created.isFailure).toBe(false);
    signIn = new SignIn(users, passwords, profiles, crypto);
  });

  test('answers the authenticated user for the right password, whatever the email case', async () => {
    const result = await signIn.execute({ email: '  ANA.Souza@exemplo.com ', password: '#Senha123' });
    expect(result.instance).toEqual({
      id: INPUT.id,
      name: 'Ana Souza',
      email: 'ana.souza@exemplo.com',
      locale: 'en',
    });
  });

  test('returns the account locale on sign-in', async () => {
    const tx = new InMemoryTransactionManager([users, passwords, profiles]);
    const otherId = 'a3c1e0b2-4d5f-4e6a-8b7c-9d0e1f2a3b4c';
    await new CreateUser(users, passwords, profiles, crypto, tx).execute({
      ...INPUT,
      id: otherId,
      email: 'carlos@exemplo.com',
      locale: 'es',
    });
    const result = await signIn.execute({ email: 'carlos@exemplo.com', password: '#Senha123' });
    expect(result.isOk).toBe(true);
    expect(result.instance.locale).toBe('es');
  });

  test.each([
    [{ email: 'ana.souza@exemplo.com', password: '#Senha124' }],
    [{ email: 'outra.pessoa@exemplo.com', password: '#Senha123' }],
    [{ email: 'not-an-email', password: '#Senha123' }],
    [{ email: 'ana.souza@exemplo.com', password: '' }],
    [{ email: 'ana.souza@exemplo.com', password: undefined }],
    [{ email: undefined, password: undefined }],
    [{ email: 'ana.souza@exemplo.com', password: 123 }],
    [{ email: 'outra.pessoa@exemplo.com', password: 123 }],
    [{ email: 'ana.souza@exemplo.com', password: {} }],
    [{ email: 'ana.souza@exemplo.com', password: true }],
  ])('answers INVALID_CREDENTIALS for %o', async (input) => {
    const result = await signIn.execute(input as unknown as SignInInput);
    expect(result.errors).toEqual([SignInErrors.INVALID_CREDENTIALS]);
  });

  test('answers INVALID_CREDENTIALS when the user has no password row', async () => {
    passwords.items.clear();
    const result = await signIn.execute({ email: INPUT.email, password: '#Senha123' });
    expect(result.errors).toEqual([SignInErrors.INVALID_CREDENTIALS]);
  });

  test('still spends one bcrypt operation when the email is unknown', async () => {
    const before = crypto.hashCalls + crypto.compareCalls;
    await signIn.execute({ email: 'outra.pessoa@exemplo.com', password: '#Senha123' });
    expect(crypto.hashCalls + crypto.compareCalls).toBe(before + 1);
  });

  test('spends one bcrypt operation when the email is known and the password is empty', async () => {
    const before = crypto.hashCalls + crypto.compareCalls;
    await signIn.execute({ email: INPUT.email, password: '' });
    expect(crypto.hashCalls + crypto.compareCalls).toBe(before + 1);
  });

  test('spends one bcrypt operation when the user has no password row', async () => {
    passwords.items.clear();
    const before = crypto.hashCalls + crypto.compareCalls;
    await signIn.execute({ email: INPUT.email, password: '#Senha123' });
    expect(crypto.hashCalls + crypto.compareCalls).toBe(before + 1);
  });

  test('turns a compare failure into INVALID_CREDENTIALS', async () => {
    crypto.compare = async () => Result.fail('data and hash must be strings');
    const result = await signIn.execute({ email: INPUT.email, password: '#Senha123' });
    expect(result.errors).toEqual([SignInErrors.INVALID_CREDENTIALS]);
  });

  test('uses the most recent password and refuses the older one', async () => {
    const hash = (await crypto.hash('#Nova1234')).instance;
    await passwords.create(
      Password.create({
        id: 'b5d2f1c3-5e6a-4f7b-9c8d-0e1f2a3b4c5d',
        userId: INPUT.id,
        value: hash,
        createdAt: new Date(Date.now() + 60_000),
      }),
    );
    expect((await signIn.execute({ email: INPUT.email, password: '#Senha123' })).errors).toEqual([
      SignInErrors.INVALID_CREDENTIALS,
    ]);
    expect((await signIn.execute({ email: INPUT.email, password: '#Nova1234' })).instance?.name).toBe('Ana Souza');
  });

  test('answers PROFILE_MISSING, not INVALID_CREDENTIALS, when the profile row is gone', async () => {
    profiles.items.clear();
    expect((await signIn.execute({ email: INPUT.email, password: '#Senha123' })).errors).toEqual([
      SignInErrors.PROFILE_MISSING,
    ]);
  });
});
