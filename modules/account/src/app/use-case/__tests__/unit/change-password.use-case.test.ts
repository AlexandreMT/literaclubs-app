import { ACCOUNT_PASSWORD_CHANGED_EVENT } from '../../..';
import { CreateUser } from '../../create-user.use-case';
import { ChangePassword, ChangePasswordErrors } from '../../change-password.use-case';
import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import { FakePasswordCrypto } from '../mock/fake-password-crypto.provider';
import { InMemoryPasswordRepository } from '../mock/in-memory-password.repository';
import { InMemoryProfileRepository } from '../mock/in-memory-profile.repository';
import { InMemoryTransactionManager } from '../mock/in-memory-transaction.manager';
import { InMemoryUserRepository } from '../mock/in-memory-user.repository';

const USER_ID = '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30';
const INPUT = { id: USER_ID, name: 'Ana Souza', email: 'ana.souza@exemplo.com', password: '#Senha123', locale: 'es' };
const NEW_PASSWORD = '#NovaSenha456';

describe('ChangePassword', () => {
  let users: InMemoryUserRepository;
  let passwords: InMemoryPasswordRepository;
  let profiles: InMemoryProfileRepository;
  let crypto: FakePasswordCrypto;
  let events: FakeEventPublisher;
  let useCase: ChangePassword;

  beforeEach(async () => {
    users = new InMemoryUserRepository();
    passwords = new InMemoryPasswordRepository();
    profiles = new InMemoryProfileRepository();
    crypto = new FakePasswordCrypto();
    events = new FakeEventPublisher();
    const tx = new InMemoryTransactionManager([users, passwords, profiles]);
    const created = await new CreateUser(users, passwords, profiles, crypto, tx).execute(INPUT);
    expect(created.isFailure).toBe(false);
    useCase = new ChangePassword(users, passwords, profiles, crypto, events);
  });

  const run = (currentPassword: unknown, newPassword: unknown = NEW_PASSWORD, userId = USER_ID, timeZone?: unknown) =>
    useCase.execute({ userId, currentPassword, newPassword, timeZone } as never);

  const userPasswords = () => [...passwords.items.values()].filter((password) => password.userId === USER_ID);

  test('inserts a new password row and keeps the old one as history', async () => {
    const result = await run('#Senha123');
    expect(result.isOk).toBe(true);
    expect(userPasswords()).toHaveLength(2);
    const current = await passwords.findCurrentByUserId(USER_ID);
    expect(current.instance!.value).toBe((await crypto.hash(NEW_PASSWORD)).instance);
  });

  test('publishes account.password_changed with userId, email, name, locale and undefined timeZone when omitted', async () => {
    await run('#Senha123');
    expect(events.published).toHaveLength(1);
    expect(events.published[0]).toMatchObject({
      name: ACCOUNT_PASSWORD_CHANGED_EVENT,
      payload: {
        userId: USER_ID,
        email: 'ana.souza@exemplo.com',
        name: 'Ana Souza',
        locale: 'es',
        timeZone: undefined,
      },
    });
    expect(events.published[0].occurredAt).toBeInstanceOf(Date);
  });

  test('publishes validated timeZone when provided on password change', async () => {
    await run('#Senha123', NEW_PASSWORD, USER_ID, 'America/New_York');
    expect(events.published).toHaveLength(1);
    expect(events.published[0].payload).toMatchObject({
      locale: 'es',
      timeZone: 'America/New_York',
    });
  });

  test('drops invalid timeZone to undefined on password change event', async () => {
    await run('#Senha123', NEW_PASSWORD, USER_ID, 'Invalid/Zone');
    expect(events.published).toHaveLength(1);
    expect(events.published[0].payload).toMatchObject({
      locale: 'es',
      timeZone: undefined,
    });
  });

  test('still changes the password when the profile cannot be loaded for the event', async () => {
    profiles.items.clear();
    const result = await run('#Senha123');
    expect(result.isOk).toBe(true);
    expect(userPasswords()).toHaveLength(2);
    expect(events.published).toEqual([]);
  });

  test.each(['#Errada123', '', undefined, 123])(
    'current password %p fails INVALID_CURRENT_PASSWORD and changes nothing',
    async (current) => {
      const result = await run(current);
      expect(result.errors).toEqual([ChangePasswordErrors.INVALID_CURRENT_PASSWORD]);
      expect(userPasswords()).toHaveLength(1);
      expect(events.published).toEqual([]);
    },
  );

  test('a weak new password fails WEAK_PASSWORD', async () => {
    const result = await run('#Senha123', 'fraca');
    expect(result.errors).toEqual(['WEAK_PASSWORD']);
    expect(userPasswords()).toHaveLength(1);
    expect(events.published).toEqual([]);
  });

  test('the same password fails PASSWORD_UNCHANGED', async () => {
    const result = await run('#Senha123', '#Senha123');
    expect(result.errors).toEqual([ChangePasswordErrors.PASSWORD_UNCHANGED]);
    expect(userPasswords()).toHaveLength(1);
    expect(events.published).toEqual([]);
  });

  test('an unknown user fails ACCOUNT_NOT_FOUND', async () => {
    const result = await run('#Senha123', NEW_PASSWORD, '11111111-2222-4333-8444-555555555555');
    expect(result.errors).toEqual([ChangePasswordErrors.ACCOUNT_NOT_FOUND]);
    expect(events.published).toEqual([]);
  });
});
