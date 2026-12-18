import { AppLocaleErrors, DEFAULT_APP_LOCALE } from '@literaclubs/shared';
import { User } from '../../user.entity';

const USER_ID = '7d0f3a52-9c1e-4b8a-a6f4-2e5d8c9b1a30';

describe('User', () => {
  test('stores the lowercased, trimmed email and defaults locale to en', () => {
    const user = User.tryCreate({ id: USER_ID, email: ' Ana.Souza@Exemplo.COM ' });
    expect(user.isOk).toBe(true);
    expect(user.instance.id).toBe(USER_ID);
    expect(user.instance.email).toBe('ana.souza@exemplo.com');
    expect(user.instance.locale).toBe(DEFAULT_APP_LOCALE);
    expect(user.instance.locale).toBe('en');
  });

  test.each([
    ['pt-PT', 'pt-BR'],
    ['pt_BR', 'pt-BR'],
    ['en-US', 'en'],
    ['es-AR', 'es'],
  ])('normalizes locale %s to %s on creation', (raw, expected) => {
    const user = User.tryCreate({ id: USER_ID, email: 'ana@exemplo.com', locale: raw });
    expect(user.isOk).toBe(true);
    expect(user.instance.locale).toBe(expected);
  });

  test('rejects an invalid locale on creation', () => {
    const result = User.tryCreate({ id: USER_ID, email: 'ana@exemplo.com', locale: 'fr-FR' });
    expect(result.isFailure).toBe(true);
    expect(result.errors).toEqual([AppLocaleErrors.INVALID_APP_LOCALE]);
  });

  test('changeLocale normalizes and updates locale on a cloned user', () => {
    const user = User.create({ id: USER_ID, email: 'ana@exemplo.com' });
    const updated = user.changeLocale('pt-PT');
    expect(updated.isOk).toBe(true);
    expect(updated.instance.locale).toBe('pt-BR');
    expect(user.locale).toBe('en');
  });

  test('changeLocale fails with INVALID_APP_LOCALE for an unsupported locale', () => {
    const user = User.create({ id: USER_ID, email: 'ana@exemplo.com', locale: 'es' });
    const updated = user.changeLocale('de-DE');
    expect(updated.isFailure).toBe(true);
    expect(updated.errors).toEqual([AppLocaleErrors.INVALID_APP_LOCALE]);
    expect(user.locale).toBe('es');
  });

  test.each([
    [{ email: 'ana@' }, 'INVALID_EMAIL'],
    [{ id: 'not-a-uuid' }, 'INVALID_ID'],
  ])('rejects %o with %s', (override, code) => {
    const result = User.tryCreate({ id: USER_ID, email: 'ana@exemplo.com', ...override });
    expect(result.errors).toContain(code);
  });
});
