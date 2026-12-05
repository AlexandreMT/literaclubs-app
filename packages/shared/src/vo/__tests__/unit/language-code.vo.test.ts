import { LANGUAGE_CODES, LanguageCode } from '../../..';

describe('LanguageCode', () => {
  test('lists ISO 639-1 codes, sorted, without the withdrawn ones', () => {
    expect(LANGUAGE_CODES.length).toBeGreaterThanOrEqual(180);
    expect([...LANGUAGE_CODES].sort()).toEqual(LANGUAGE_CODES);
    expect(LANGUAGE_CODES).toEqual(expect.arrayContaining(['pt', 'es', 'en', 'fr', 'gn']));
  });

  test.each(['iw', 'in', 'ji', 'jw', 'mo', 'sh'])('does not list the withdrawn code %p', (code) => {
    expect(LANGUAGE_CODES).not.toContain(code);
  });

  test.each([
    ['PT', 'pt'],
    [' es ', 'es'],
  ])('normalizes %p to %p', (input, expected) => {
    expect(LanguageCode.tryCreate(input).instance.value).toBe(expected);
  });

  test.each(['', 'por', 'xx', undefined])('refuses %p with INVALID_LANGUAGE_CODE', (input) => {
    expect(LanguageCode.tryCreate(input as unknown as string).errors).toEqual(['INVALID_LANGUAGE_CODE']);
  });

  test('create returns the instance or throws', () => {
    expect(LanguageCode.create('EN').value).toBe('en');
    expect(() => LanguageCode.create('xx')).toThrow();
  });

  test('constructor refuses an unknown code', () => {
    expect(() => new LanguageCode('xx')).toThrow('INVALID_LANGUAGE_CODE');
  });
});
