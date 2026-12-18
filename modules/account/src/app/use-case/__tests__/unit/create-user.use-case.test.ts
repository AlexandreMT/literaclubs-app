import { CreateUser, CreateUserErrors, CreateUserInput } from '../../create-user.use-case';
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

function setup() {
  const users = new InMemoryUserRepository();
  const passwords = new InMemoryPasswordRepository();
  const profiles = new InMemoryProfileRepository();
  const crypto = new FakePasswordCrypto();
  const tx = new InMemoryTransactionManager([users, passwords, profiles]);
  return { users, passwords, profiles, crypto, useCase: new CreateUser(users, passwords, profiles, crypto, tx) };
}

describe('CreateUser', () => {
  test('creates the user, a profile with the same id and a hashed password owned by the user', async () => {
    const { users, passwords, profiles, useCase } = setup();
    const result = await useCase.execute({ ...INPUT, email: '  Ana.Souza@Exemplo.COM ' });
    expect(result.instance).toEqual({
      id: INPUT.id,
      name: 'Ana Souza',
      email: 'ana.souza@exemplo.com',
      avatarUrl: undefined,
      locale: 'en',
    });
    expect(users.items.get(INPUT.id)?.email).toBe('ana.souza@exemplo.com');
    expect(users.items.get(INPUT.id)?.locale).toBe('en');
    expect(profiles.items.get(INPUT.id)?.name).toBe('Ana Souza');
    const [password] = [...passwords.items.values()];
    expect(passwords.items.size).toBe(1);
    expect(password.id).not.toBe(INPUT.id);
    expect(password.userId).toBe(INPUT.id);
    expect(password.value).not.toBe('#Senha123');
  });

  test('persists and returns the normalized locale when provided', async () => {
    const { users, useCase } = setup();
    const result = await useCase.execute({ ...INPUT, locale: 'pt-PT' });
    expect(result.isOk).toBe(true);
    expect(result.instance.locale).toBe('pt-BR');
    expect(users.items.get(INPUT.id)?.locale).toBe('pt-BR');

    const second = await useCase.execute({
      ...INPUT,
      id: 'a3c1e0b2-4d5f-4e6a-8b7c-9d0e1f2a3b4c',
      email: 'other@exemplo.com',
      locale: 'es-AR',
    });
    expect(second.isOk).toBe(true);
    expect(second.instance.locale).toBe('es');
    expect(users.items.get('a3c1e0b2-4d5f-4e6a-8b7c-9d0e1f2a3b4c')?.locale).toBe('es');
  });

  test('fails INVALID_APP_LOCALE when an unsupported locale is given and saves nothing', async () => {
    const { users, passwords, profiles, useCase } = setup();
    const result = await useCase.execute({ ...INPUT, locale: 'fr-FR' });
    expect(result.errors).toEqual(['INVALID_APP_LOCALE']);
    expect(users.items.size + passwords.items.size + profiles.items.size).toBe(0);
  });

  test('refuses an email already in use, whatever its case', async () => {
    const { useCase } = setup();
    await useCase.execute(INPUT);
    const again = await useCase.execute({
      ...INPUT,
      id: 'a3c1e0b2-4d5f-4e6a-8b7c-9d0e1f2a3b4c',
      email: 'ANA.SOUZA@exemplo.com',
    });
    expect(again.errors).toEqual([CreateUserErrors.EMAIL_ALREADY_IN_USE]);
  });

  test.each([
    [{ name: 'Ana' }, 'MUST_HAVE_FIRST_AND_LAST_NAME'],
    [{ email: 'ana@' }, 'INVALID_EMAIL'],
    [{ password: 'senha123' }, 'WEAK_PASSWORD'],
    [{ name: undefined }, 'NAME_TOO_SHORT'],
    [{ email: undefined }, 'INVALID_EMAIL'],
    [{ password: undefined }, 'WEAK_PASSWORD'],
    [{ email: 123 }, 'INVALID_EMAIL'],
    [{ name: 123 }, 'NAME_TOO_SHORT'],
    [{ password: 123 }, 'WEAK_PASSWORD'],
  ])('fails %o with %s and saves nothing', async (override, code) => {
    const { users, passwords, profiles, useCase } = setup();
    const result = await useCase.execute({ ...INPUT, ...override } as unknown as CreateUserInput);
    expect(result.errors).toContain(code);
    expect(users.items.size + passwords.items.size + profiles.items.size).toBe(0);
  });

  test('fails when hashing fails', async () => {
    const { crypto, users, useCase } = setup();
    crypto.failOnHash = 'HASH_FAILED';
    expect((await useCase.execute(INPUT)).errors).toContain('HASH_FAILED');
    expect(users.items.size).toBe(0);
  });

  test('leaves no user behind when saving the password fails', async () => {
    const { passwords, users, useCase } = setup();
    passwords.failOnCreate = 'DB_ERROR';
    expect((await useCase.execute(INPUT)).errors).toContain('DB_ERROR');
    expect(users.items.size).toBe(0);
  });

  test('leaves nothing behind when saving the profile fails', async () => {
    const { users, passwords, profiles, useCase } = setup();
    profiles.failOnCreate = 'DB_ERROR';
    expect((await useCase.execute(INPUT)).errors).toContain('DB_ERROR');
    expect(users.items.size + passwords.items.size + profiles.items.size).toBe(0);
  });
});
