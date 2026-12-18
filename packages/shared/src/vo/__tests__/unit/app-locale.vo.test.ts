import { APP_LOCALES, AppLocale, AppLocaleErrors, DEFAULT_APP_LOCALE, resolveAppLocale } from '../../app-locale.vo';

describe('AppLocale', () => {
  test('exposes the three supported locales with en as default', () => {
    expect(APP_LOCALES).toEqual(['pt-BR', 'en', 'es']);
    expect(DEFAULT_APP_LOCALE).toBe('en');
  });

  test.each([
    ['pt-BR', 'pt-BR'],
    ['pt-br', 'pt-BR'],
    ['PT_BR', 'pt-BR'],
    ['pt', 'pt-BR'],
    ['pt-PT', 'pt-BR'],
    ['pt-AO', 'pt-BR'],
    ['en', 'en'],
    ['en-US', 'en'],
    ['en_GB', 'en'],
    ['EN-au', 'en'],
    ['es', 'es'],
    ['es-ES', 'es'],
    ['es-AR', 'es'],
    ['es-419', 'es'],
    ['  es_MX  ', 'es'],
  ])('normalizes %p to %p', (raw, expected) => {
    const result = AppLocale.tryCreate(raw);
    expect(result.isOk).toBe(true);
    expect(result.instance.value).toBe(expected);
  });

  test.each(['', '   ', 'fr', 'fr-FR', 'de-DE', 'ja', 'ptbr', 'english', 'pt-', 'pt--BR', null, undefined, 123, {}])(
    'rejects %p with INVALID_APP_LOCALE',
    (raw) => {
      const result = AppLocale.tryCreate(raw);
      expect(result.isFailure).toBe(true);
      expect(result.errors).toEqual([AppLocaleErrors.INVALID_APP_LOCALE]);
    },
  );

  test('create throws when invalid and returns the value object when valid', () => {
    expect(AppLocale.create('pt-PT').value).toBe('pt-BR');
    expect(() => AppLocale.create('fr-FR')).toThrow(AppLocaleErrors.INVALID_APP_LOCALE);
  });
});

describe('resolveAppLocale', () => {
  test('resolves a single candidate or Accept-Language header honoring q weights', () => {
    expect(resolveAppLocale('pt-BR')).toBe('pt-BR');
    expect(resolveAppLocale('fr-FR,fr;q=0.9,pt-PT;q=0.8,en;q=0.7')).toBe('pt-BR');
    expect(resolveAppLocale('de;q=0.9,es-419;q=0.5,en-US;q=0.8')).toBe('en');
    expect(resolveAppLocale('es-AR;q=0.8,pt-BR;q=0.8')).toBe('es');
  });

  test('ignores entries with q=0 or malformed weights outside [0, 1]', () => {
    expect(resolveAppLocale('pt-BR;q=0,es;q=0.5')).toBe('es');
    expect(resolveAppLocale('pt-BR;q=0')).toBe('en');
    expect(resolveAppLocale('pt-BR;q=1.5,es;q=0.4')).toBe('es');
    expect(resolveAppLocale('pt-BR;q=-0.2,es;q=0.4')).toBe('es');
    expect(resolveAppLocale('pt-BR;q=abc,es;q=0.4')).toBe('es');
  });

  test('handles extra parameters and whitespace around q', () => {
    expect(resolveAppLocale(' fr-FR ; q = 0.9 , es-ES ; level=1 ; q = 0.7 ')).toBe('es');
  });

  test.each([undefined, null, '', '   ', '*', 'ja,fr;q=0.8', ';;;,,,'])(
    'falls back to DEFAULT_APP_LOCALE for %p',
    (header) => {
      expect(resolveAppLocale(header)).toBe('en');
    },
  );

  test('honors a custom fallback when nothing matches', () => {
    expect(resolveAppLocale('ja,fr;q=0.8', 'pt-BR')).toBe('pt-BR');
  });
});
