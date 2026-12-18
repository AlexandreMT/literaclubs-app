import { resolveRequestLocale } from '../../request-locale.util';

describe('resolveRequestLocale', () => {
  test('delegates Accept-Language negotiation to resolveAppLocale', () => {
    expect(resolveRequestLocale('pt-PT,en;q=0.8')).toBe('pt-BR');
    expect(resolveRequestLocale('fr-FR,es-AR;q=0.7')).toBe('es');
    expect(resolveRequestLocale('ja,fr;q=0.8')).toBe('en');
    expect(resolveRequestLocale(undefined)).toBe('en');
  });
});
