import { EmailChange } from '../../../../email-change';
import { User } from '../../../../user';
import { ConfirmEmailChange } from '../../confirm-email-change.use-case';
import { CreateUser } from '../../create-user.use-case';
import { RequestEmailChange } from '../../request-email-change.use-case';
import { FakeEventPublisher } from '../mock/fake-event-publisher.provider';
import { FakeMailSender } from '../mock/fake-mail-sender.provider';
import { FakePasswordCrypto } from '../mock/fake-password-crypto.provider';
import { FakeSecureToken } from '../mock/fake-secure-token.provider';
import { InMemoryEmailChangeRepository } from '../mock/in-memory-email-change.repository';
import { InMemoryPasswordRepository } from '../mock/in-memory-password.repository';
import { InMemoryProfileRepository } from '../mock/in-memory-profile.repository';
import { InMemoryTransactionManager } from '../mock/in-memory-transaction.manager';
import { InMemoryUserRepository } from '../mock/in-memory-user.repository';

const USER_ID = '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30';
const OTHER_ID = '2c5b7a10-3e4d-4f6a-8b9c-0d1e2f3a4b5c';
const REQUEST = {
  userId: USER_ID,
  newEmail: 'nova@exemplo.com',
  currentPassword: '#Senha123',
  confirmationUrl: 'http://localhost:3000/confirm-email',
};

describe('ConfirmEmailChange', () => {
  let users: InMemoryUserRepository;
  let changes: InMemoryEmailChangeRepository;
  let request: RequestEmailChange;
  let useCase: ConfirmEmailChange;

  beforeEach(async () => {
    users = new InMemoryUserRepository();
    const passwords = new InMemoryPasswordRepository();
    const profiles = new InMemoryProfileRepository();
    changes = new InMemoryEmailChangeRepository();
    const crypto = new FakePasswordCrypto();
    const token = new FakeSecureToken();
    const tx = new InMemoryTransactionManager([users, changes]);
    const create = new CreateUser(
      users,
      passwords,
      profiles,
      crypto,
      new InMemoryTransactionManager([users, passwords, profiles]),
    );
    await create.execute({ id: USER_ID, name: 'Ana Souza', email: 'ana.souza@exemplo.com', password: '#Senha123' });
    request = new RequestEmailChange(
      users,
      passwords,
      profiles,
      changes,
      crypto,
      token,
      new FakeMailSender(),
      new FakeEventPublisher(),
    );
    useCase = new ConfirmEmailChange(users, changes, token, tx);
  });

  const run = (token: unknown) => useCase.execute({ token } as never);
  const email = () => users.items.get(USER_ID)!.email;

  test('a valid token changes the e-mail, marks confirmedAt and answers the userId', async () => {
    await request.execute(REQUEST);
    const result = await run('token-1');
    expect(result.instance).toEqual({ userId: USER_ID });
    expect(email()).toBe('nova@exemplo.com');
    expect([...changes.items.values()][0].confirmedAt).toBeInstanceOf(Date);
  });

  test('the same token twice fails EMAIL_CHANGE_LINK_INVALID the second time', async () => {
    await request.execute(REQUEST);
    await run('token-1');
    const second = await run('token-1');
    expect(second.errors).toContain('EMAIL_CHANGE_LINK_INVALID');
  });

  test('the token of an earlier request fails after a newer request', async () => {
    await request.execute(REQUEST);
    await request.execute({ ...REQUEST, newEmail: 'outra@exemplo.com' });
    const old = await run('token-1');
    expect(old.errors).toContain('EMAIL_CHANGE_LINK_INVALID');
    expect(email()).toBe('ana.souza@exemplo.com');
    expect((await run('token-2')).isOk).toBe(true);
    expect(email()).toBe('outra@exemplo.com');
  });

  test('an expired token fails EMAIL_CHANGE_LINK_INVALID', async () => {
    const past = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const change = EmailChange.start({
      id: '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed',
      userId: USER_ID,
      newEmail: 'nova@exemplo.com',
      tokenHash: 'hash:old',
      now: past,
    }).instance;
    await changes.create(change);
    const result = await run('old');
    expect(result.errors).toContain('EMAIL_CHANGE_LINK_INVALID');
    expect(email()).toBe('ana.souza@exemplo.com');
  });

  test.each(['unknown', '', undefined, 42])('token %p fails EMAIL_CHANGE_LINK_INVALID', async (token) => {
    await request.execute(REQUEST);
    const result = await run(token);
    expect(result.errors).toContain('EMAIL_CHANGE_LINK_INVALID');
  });

  test('a change whose user is gone fails EMAIL_CHANGE_LINK_INVALID', async () => {
    await request.execute(REQUEST);
    users.items.delete(USER_ID);
    expect((await run('token-1')).errors).toContain('EMAIL_CHANGE_LINK_INVALID');
  });

  test('an address taken after the request fails EMAIL_ALREADY_IN_USE and changes nothing', async () => {
    await request.execute(REQUEST);
    await users.create(User.create({ id: OTHER_ID, email: 'nova@exemplo.com' }));
    const result = await run('token-1');
    expect(result.errors).toContain('EMAIL_ALREADY_IN_USE');
    expect(email()).toBe('ana.souza@exemplo.com');
    expect([...changes.items.values()][0].confirmedAt).toBeUndefined();
  });

  test('a failed user write rolls the transaction back', async () => {
    await request.execute(REQUEST);
    users.failOnUpdate = 'EMAIL_ALREADY_IN_USE';
    const result = await run('token-1');
    expect(result.errors).toContain('EMAIL_ALREADY_IN_USE');
    expect(email()).toBe('ana.souza@exemplo.com');
    expect([...changes.items.values()][0].confirmedAt).toBeUndefined();
  });

  test('a failed change write rolls back the e-mail already updated', async () => {
    await request.execute(REQUEST);
    changes.failOnUpdate = 'DB_DOWN';
    const result = await run('token-1');
    expect(result.errors).toContain('DB_DOWN');
    expect(email()).toBe('ana.souza@exemplo.com');
  });
});
