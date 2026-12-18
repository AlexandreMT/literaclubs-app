import { ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT, ACCOUNT_MAIL_TEMPLATES } from '../../..';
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
const OTHER_ACCOUNT_EMAIL = 'bia@exemplo.com';
const URL = 'http://localhost:3000/confirm-email';
const INPUT = { userId: USER_ID, newEmail: 'nova@exemplo.com', currentPassword: '#Senha123', confirmationUrl: URL };

describe('RequestEmailChange', () => {
  let users: InMemoryUserRepository;
  let changes: InMemoryEmailChangeRepository;
  let mail: FakeMailSender;
  let events: FakeEventPublisher;
  let useCase: RequestEmailChange;

  beforeEach(async () => {
    users = new InMemoryUserRepository();
    const passwords = new InMemoryPasswordRepository();
    const profiles = new InMemoryProfileRepository();
    changes = new InMemoryEmailChangeRepository();
    const crypto = new FakePasswordCrypto();
    mail = new FakeMailSender();
    events = new FakeEventPublisher();
    const tx = new InMemoryTransactionManager([users, passwords, profiles]);
    const create = new CreateUser(users, passwords, profiles, crypto, tx);
    await create.execute({
      id: USER_ID,
      name: 'Ana Souza',
      email: 'ana.souza@exemplo.com',
      password: '#Senha123',
      locale: 'pt-BR',
    });
    await create.execute({
      id: OTHER_ID,
      name: 'Bia Lima',
      email: OTHER_ACCOUNT_EMAIL,
      password: '#Senha123',
      locale: 'es',
    });
    useCase = new RequestEmailChange(users, passwords, profiles, changes, crypto, new FakeSecureToken(), mail, events);
  });

  const run = (override: Record<string, unknown> = {}) => useCase.execute({ ...INPUT, ...override } as never);

  test('a free address stores one pending change, sends the confirmation link synchronously, and publishes a pending event', async () => {
    const result = await run();
    expect(result.isOk).toBe(true);
    expect(changes.items.size).toBe(1);
    const stored = [...changes.items.values()][0];
    expect(stored.tokenHash).toBe('hash:token-1');
    expect(stored.newEmail).toBe('nova@exemplo.com');
    expect(mail.sent).toEqual([
      {
        to: 'nova@exemplo.com',
        template: ACCOUNT_MAIL_TEMPLATES.EMAIL_CHANGE_CONFIRMATION,
        locale: 'pt-BR',
        params: { name: 'Ana Souza', link: 'http://localhost:3000/confirm-email?token=token-1' },
      },
    ]);
    expect(events.published).toHaveLength(1);
    expect(events.published[0]).toMatchObject({
      name: ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
      payload: {
        kind: 'pending',
        userId: USER_ID,
        currentEmail: 'ana.souza@exemplo.com',
        maskedNewEmail: 'n•••@exemplo.com',
        name: 'Ana Souza',
        locale: 'pt-BR',
      },
    });
  });

  test('an address in use stores nothing, sends no sync mail, publishes an in_use event, and answers ok like a free one', async () => {
    const result = await run({ newEmail: OTHER_ACCOUNT_EMAIL });
    expect(result.isOk).toBe(true);
    expect(changes.items.size).toBe(0);
    expect(mail.sent).toEqual([]);
    expect(events.published).toHaveLength(1);
    expect(events.published[0]).toMatchObject({
      name: ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
      payload: {
        kind: 'in_use',
        userId: USER_ID,
        currentEmail: 'ana.souza@exemplo.com',
        targetEmail: OTHER_ACCOUNT_EMAIL,
        maskedNewEmail: 'b•••@exemplo.com',
        name: 'Ana Souza',
        locale: 'pt-BR',
        targetLocale: 'es',
      },
    });
  });

  test('an in-use request expires the earlier pending link', async () => {
    await run();
    await run({ newEmail: OTHER_ACCOUNT_EMAIL });
    const [first] = [...changes.items.values()];
    expect(changes.items.size).toBe(1);
    expect(first.isUsable(new Date())).toBe(false);
  });

  test('a new request expires the earlier pending change', async () => {
    await run();
    await run({ newEmail: 'outra@exemplo.com' });
    const [first, second] = [...changes.items.values()];
    expect(first.isUsable(new Date())).toBe(false);
    expect(second.isUsable(new Date())).toBe(true);
    expect(second.tokenHash).toBe('hash:token-2');
  });

  test('the address is compared after normalization', async () => {
    const result = await run({ newEmail: '  ANA.Souza@Exemplo.com ' });
    expect(result.errors).toContain('EMAIL_UNCHANGED');
    expect(changes.items.size).toBe(0);
    expect(mail.sent).toHaveLength(0);
    expect(events.published).toHaveLength(0);
  });

  test.each([
    [{ currentPassword: 'wrong password' }, 'INVALID_CURRENT_PASSWORD'],
    [{ currentPassword: '' }, 'INVALID_CURRENT_PASSWORD'],
    [{ currentPassword: undefined }, 'INVALID_CURRENT_PASSWORD'],
    [{ newEmail: 'not-an-email' }, 'INVALID_EMAIL'],
    [{ userId: '3f1c8d2e-5a6b-4c7d-9e0f-1a2b3c4d5e6f' }, 'ACCOUNT_NOT_FOUND'],
  ])('%o fails %s and sends or publishes nothing', async (override, code) => {
    const result = await run(override);
    expect(result.errors).toContain(code);
    expect(changes.items.size).toBe(0);
    expect(mail.sent).toHaveLength(0);
    expect(events.published).toHaveLength(0);
  });

  test('a wrong password on an in-use address does not reveal it', async () => {
    const result = await run({ newEmail: OTHER_ACCOUNT_EMAIL, currentPassword: 'nope' });
    expect(result.errors).toContain('INVALID_CURRENT_PASSWORD');
    expect(mail.sent).toHaveLength(0);
    expect(events.published).toHaveLength(0);
  });

  test('a failed confirmation link fails MAIL_DELIVERY_FAILED and publishes no event', async () => {
    mail.failFor = ACCOUNT_MAIL_TEMPLATES.EMAIL_CHANGE_CONFIRMATION;
    const result = await run();
    expect(result.errors).toContain('MAIL_DELIVERY_FAILED');
    expect(mail.sent).toHaveLength(0);
    expect(events.published).toHaveLength(0);
  });
});
