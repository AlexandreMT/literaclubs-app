import { CreateUser } from '../../create-user.use-case';
import { ChangePassword, ChangePasswordErrors } from '../../change-password.use-case';
import { FakeMailSender } from '../mock/fake-mail-sender.provider';
import { FakePasswordCrypto } from '../mock/fake-password-crypto.provider';
import { InMemoryPasswordRepository } from '../mock/in-memory-password.repository';
import { InMemoryProfileRepository } from '../mock/in-memory-profile.repository';
import { InMemoryTransactionManager } from '../mock/in-memory-transaction.manager';
import { InMemoryUserRepository } from '../mock/in-memory-user.repository';

const USER_ID = '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30';
const INPUT = { id: USER_ID, name: 'Ana Souza', email: 'ana.souza@exemplo.com', password: '#Senha123' };
const NEW_PASSWORD = '#NovaSenha456';

describe('ChangePassword', () => {
  let users: InMemoryUserRepository;
  let passwords: InMemoryPasswordRepository;
  let profiles: InMemoryProfileRepository;
  let crypto: FakePasswordCrypto;
  let mail: FakeMailSender;
  let useCase: ChangePassword;

  beforeEach(async () => {
    users = new InMemoryUserRepository();
    passwords = new InMemoryPasswordRepository();
    profiles = new InMemoryProfileRepository();
    crypto = new FakePasswordCrypto();
    mail = new FakeMailSender();
    const tx = new InMemoryTransactionManager([users, passwords, profiles]);
    const created = await new CreateUser(users, passwords, profiles, crypto, tx).execute(INPUT);
    expect(created.isFailure).toBe(false);
    useCase = new ChangePassword(users, passwords, profiles, crypto, mail);
  });

  const run = (currentPassword: unknown, newPassword: unknown = NEW_PASSWORD, userId = USER_ID) =>
    useCase.execute({ userId, currentPassword, newPassword } as never);

  const userPasswords = () => [...passwords.items.values()].filter((password) => password.userId === USER_ID);

  test('inserts a new password row and keeps the old one as history', async () => {
    const result = await run('#Senha123');
    expect(result.instance).toEqual({ noticeDelivered: true });
    expect(userPasswords()).toHaveLength(2);
    const current = await passwords.findCurrentByUserId(USER_ID);
    expect(current.instance!.value).toBe((await crypto.hash(NEW_PASSWORD)).instance);
  });

  test('sends passwordChangedNotice to the account e-mail with the name', async () => {
    await run('#Senha123');
    expect(mail.sent).toEqual([
      { to: 'ana.souza@exemplo.com', template: 'passwordChangedNotice', params: { name: 'Ana Souza' } },
    ]);
  });

  test('a failed notice still changes the password and answers noticeDelivered: false', async () => {
    mail.failFor = 'passwordChangedNotice';
    const result = await run('#Senha123');
    expect(result.isOk).toBe(true);
    expect(result.instance).toEqual({ noticeDelivered: false });
    expect(userPasswords()).toHaveLength(2);
  });

  test.each(['#Errada123', '', undefined, 123])(
    'current password %p fails INVALID_CURRENT_PASSWORD and changes nothing',
    async (current) => {
      const result = await run(current);
      expect(result.errors).toEqual([ChangePasswordErrors.INVALID_CURRENT_PASSWORD]);
      expect(userPasswords()).toHaveLength(1);
      expect(mail.sent).toEqual([]);
    },
  );

  test('a weak new password fails WEAK_PASSWORD', async () => {
    const result = await run('#Senha123', 'fraca');
    expect(result.errors).toEqual(['WEAK_PASSWORD']);
    expect(userPasswords()).toHaveLength(1);
  });

  test('the same password fails PASSWORD_UNCHANGED', async () => {
    const result = await run('#Senha123', '#Senha123');
    expect(result.errors).toEqual([ChangePasswordErrors.PASSWORD_UNCHANGED]);
    expect(userPasswords()).toHaveLength(1);
    expect(mail.sent).toEqual([]);
  });

  test('an unknown user fails ACCOUNT_NOT_FOUND', async () => {
    const result = await run('#Senha123', NEW_PASSWORD, '11111111-2222-4333-8444-555555555555');
    expect(result.errors).toEqual([ChangePasswordErrors.ACCOUNT_NOT_FOUND]);
  });
});
