import { AppLocaleErrors } from '@literaclubs/shared';
import { User, UserErrors } from '../../../../user';
import { ChangeAccountLocale, ChangeAccountLocaleErrors } from '../../change-account-locale.use-case';
import { InMemoryUserRepository } from '../mock/in-memory-user.repository';

const USER_ID = '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30';

describe('ChangeAccountLocale', () => {
  let users: InMemoryUserRepository;
  let useCase: ChangeAccountLocale;

  beforeEach(async () => {
    users = new InMemoryUserRepository();
    await users.create(User.create({ id: USER_ID, email: 'ana@exemplo.com', locale: 'en' }));
    useCase = new ChangeAccountLocale(users);
  });

  test('normalizes and persists the new locale on the user', async () => {
    const result = await useCase.execute({ userId: USER_ID, locale: 'pt-PT' });

    expect(result.isOk).toBe(true);
    expect(users.items.get(USER_ID)?.locale).toBe('pt-BR');
  });

  test('returns ok without calling update when the locale is unchanged', async () => {
    const updateSpy = jest.spyOn(users, 'update');

    const result = await useCase.execute({ userId: USER_ID, locale: 'en-US' });

    expect(result.isOk).toBe(true);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  test('fails with INVALID_APP_LOCALE for an unsupported locale', async () => {
    const result = await useCase.execute({ userId: USER_ID, locale: 'fr-FR' });

    expect(result.errors).toEqual([AppLocaleErrors.INVALID_APP_LOCALE]);
    expect(users.items.get(USER_ID)?.locale).toBe('en');
  });

  test('fails with ACCOUNT_NOT_FOUND for an unknown user', async () => {
    const result = await useCase.execute({
      userId: '11111111-2222-4333-8444-555555555555',
      locale: 'es',
    });

    expect(result.errors).toEqual([ChangeAccountLocaleErrors.ACCOUNT_NOT_FOUND]);
    expect(ChangeAccountLocaleErrors.ACCOUNT_NOT_FOUND).toBe(UserErrors.ACCOUNT_NOT_FOUND);
  });
});
