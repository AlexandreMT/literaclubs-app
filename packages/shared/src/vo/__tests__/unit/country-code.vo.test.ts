import { COUNTRY_CODES, CountryCode } from '../../..';

describe('CountryCode', () => {
  test('lists the 249 assigned ISO 3166-1 alpha-2 codes, sorted', () => {
    expect(COUNTRY_CODES).toHaveLength(249);
    expect([...COUNTRY_CODES].sort()).toEqual(COUNTRY_CODES);
    expect(COUNTRY_CODES).toEqual(expect.arrayContaining(['BR', 'PT', 'US', 'AO']));
  });

  test.each(['UK', 'EU', 'XK'])('does not list the unassigned code %p', (code) => {
    expect(COUNTRY_CODES).not.toContain(code);
  });

  test.each([
    ['br', 'BR'],
    [' pt ', 'PT'],
  ])('normalizes %p to %p', (input, expected) => {
    expect(CountryCode.tryCreate(input).instance.value).toBe(expected);
  });

  test.each(['', 'BRA', 'XX', '12', undefined])('refuses %p with INVALID_COUNTRY_CODE', (input) => {
    expect(CountryCode.tryCreate(input as unknown as string).errors).toEqual(['INVALID_COUNTRY_CODE']);
  });

  test('create returns the instance or throws', () => {
    expect(CountryCode.create('ao').value).toBe('AO');
    expect(() => CountryCode.create('XX')).toThrow();
  });

  test('constructor refuses an unknown code', () => {
    expect(() => new CountryCode('XX')).toThrow('INVALID_COUNTRY_CODE');
  });
});
