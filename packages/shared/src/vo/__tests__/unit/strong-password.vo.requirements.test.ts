import { StrongPassword } from '../../..';

describe('StrongPassword.checkRequirements', () => {
  test('lists the five requirements in order, all unmet for an empty value', () => {
    expect(StrongPassword.checkRequirements('')).toEqual([
      { requirement: 'minLength', met: false },
      { requirement: 'uppercase', met: false },
      { requirement: 'lowercase', met: false },
      { requirement: 'number', met: false },
      { requirement: 'symbol', met: false },
    ]);
  });

  test('marks each requirement on its own', () => {
    const met = Object.fromEntries(StrongPassword.checkRequirements('abc1').map((c) => [c.requirement, c.met]));
    expect(met).toEqual({ minLength: false, uppercase: false, lowercase: true, number: true, symbol: false });
  });

  test('treats undefined as an empty value', () => {
    expect(StrongPassword.checkRequirements(undefined).every((c) => !c.met)).toBe(true);
  });

  test('#Senha123 meets every requirement and is accepted', () => {
    expect(StrongPassword.checkRequirements('#Senha123').every((c) => c.met)).toBe(true);
    expect(StrongPassword.tryCreate('#Senha123').isOk).toBe(true);
  });

  test('exposes MIN_LENGTH as 8', () => {
    expect(StrongPassword.MIN_LENGTH).toBe(8);
  });
});

describe('StrongPassword.tryCreate with empty input', () => {
  test('returns WEAK_PASSWORD for undefined without throwing', () => {
    const result = StrongPassword.tryCreate(undefined as unknown as string);
    expect(result.isFailure).toBe(true);
    expect(result.errors).toContain('WEAK_PASSWORD');
  });
});
