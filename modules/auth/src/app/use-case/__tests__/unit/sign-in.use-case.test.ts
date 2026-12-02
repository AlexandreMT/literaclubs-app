import { Result } from '@literaclubs/shared';
import { CreateUser } from '../../create-user.use-case';
import { SignIn, SignInErrors, SignInInput } from '../../sign-in.use-case';
import { FakePasswordCrypto } from '../mock/fake-password-crypto.provider';
import { InMemoryPasswordRepository } from '../mock/in-memory-password.repository';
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
  let crypto: FakePasswordCrypto;
  let signIn: SignIn;

  beforeEach(async () => {
    users = new InMemoryUserRepository();
    passwords = new InMemoryPasswordRepository();
    crypto = new FakePasswordCrypto();
    const tx = new InMemoryTransactionManager([users, passwords]);
    const created = await new CreateUser(users, passwords, crypto, tx).execute(INPUT);
    expect(created.isFailure).toBe(false);
    signIn = new SignIn(users, passwords, crypto);
  });

  test('answers the authenticated user for the right password, whatever the email case', async () => {
    const result = await signIn.execute({ email: '  ANA.Souza@exemplo.com ', password: '#Senha123' });
    expect(result.instance).toEqual({ id: INPUT.id, name: 'Ana Souza', email: 'ana.souza@exemplo.com' });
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
});
