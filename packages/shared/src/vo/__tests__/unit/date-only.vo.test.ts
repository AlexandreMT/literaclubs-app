import { DateOnly } from '../../..';

describe('DateOnly', () => {
  test('should create valid date-only with create', () => {
    const value = DateOnly.create('2026-03-16');

    expect(value.value).toBe('2026-03-16');
  });

  test('should create valid date-only from ISO string', () => {
    const result = DateOnly.tryCreate('2026-03-16');

    expect(result.isOk).toBe(true);
    expect(result.instance.value).toBe('2026-03-16');
  });

  test('should trim value before normalizing', () => {
    const result = DateOnly.tryCreate(' 2026-03-16 ');

    expect(result.isOk).toBe(true);
    expect(result.instance.value).toBe('2026-03-16');
  });

  test('should normalize full datetime strings to date-only', () => {
    const result = DateOnly.tryCreate('2026-03-16T15:45:30.000Z');

    expect(result.isOk).toBe(true);
    expect(result.instance.value).toBe('2026-03-16');
  });

  test('should keep the written date when the string has a negative offset late at night', () => {
    const result = DateOnly.tryCreate('2026-12-03T22:00:00-03:00');

    expect(result.isOk).toBe(true);
    expect(result.instance.value).toBe('2026-12-03');
  });

  test('should keep the written date when the string has a positive offset at midnight', () => {
    const result = DateOnly.tryCreate('2026-12-03T00:00:00+09:00');

    expect(result.isOk).toBe(true);
    expect(result.instance.value).toBe('2026-12-03');
  });

  test('should fail when the date part of a datetime string is invalid', () => {
    const result = DateOnly.tryCreate('2026-02-30T10:00:00Z');

    expect(result.isFailure).toBe(true);
    expect(result.errors).toContain('INVALID_DATE_ONLY');
  });

  test('should fail when the string does not start with YYYY-MM-DD', () => {
    const result = DateOnly.tryCreate('March 16, 2026');

    expect(result.isFailure).toBe(true);
    expect(result.errors).toContain('INVALID_DATE_ONLY');
  });

  test('should create from date instance', () => {
    const result = DateOnly.tryCreate(new Date('2026-03-16T23:59:59.000Z'));

    expect(result.isOk).toBe(true);
    expect(result.instance.value).toBe('2026-03-16');
    expect(result.instance.asDate.toISOString()).toBe('2026-03-16T00:00:00.000Z');
  });

  test('should fail when date is invalid', () => {
    const result = DateOnly.tryCreate('2026-02-30');

    expect(result.isFailure).toBe(true);
    expect(result.errors).toContain('INVALID_DATE_ONLY');
  });

  test('should fail when receives an invalid date instance', () => {
    const result = DateOnly.tryCreate(new Date('invalid'));

    expect(result.isFailure).toBe(true);
    expect(result.errors).toContain('INVALID_DATE_ONLY');
  });

  test('should fail when value is empty', () => {
    const result = DateOnly.tryCreate('   ');

    expect(result.isFailure).toBe(true);
    expect(result.errors).toContain('INVALID_DATE_ONLY');
  });

  test('should fallback to default error when thrown value has no message', () => {
    // normalize is private: the test reaches it through the class object.
    const target = DateOnly as unknown as { normalize: (value: unknown) => string };
    const originalNormalize = target.normalize;
    target.normalize = () => {
      throw {};
    };

    const result = DateOnly.tryCreate('2026-03-16');

    expect(result.isFailure).toBe(true);
    expect(result.errors).toContain('INVALID_DATE_ONLY');

    target.normalize = originalNormalize;
  });

  test('should throw when create receives invalid value', () => {
    expect(() => DateOnly.create('invalid-date')).toThrow('INVALID_DATE_ONLY');
  });

  test('addDays moves by calendar days across month and year boundaries', () => {
    expect(DateOnly.create('2026-12-31').addDays(1).value).toBe('2027-01-01');
    expect(DateOnly.create('2027-03-01').addDays(-1).value).toBe('2027-02-28');
    expect(DateOnly.create('2026-12-20').addDays(0).value).toBe('2026-12-20');
  });
});
