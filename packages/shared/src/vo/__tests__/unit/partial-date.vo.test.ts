import { PartialDate } from '../../partial-date.vo';

describe('PartialDate', () => {
  test.each([
    ['2019', 'year', '2019-01-01'],
    ['2019-03', 'month', '2019-03-01'],
    ['2019-03-05', 'day', '2019-03-05'],
    [' 2019-03 ', 'month', '2019-03-01'],
  ])('%s has precision %s and starts on %s', (raw, precision, firstDay) => {
    const date = PartialDate.create(raw);
    expect(date.precision).toBe(precision);
    expect(date.firstDay).toBe(firstDay);
    expect(date.year).toBe(2019);
  });

  test.each(['', '19', '2019-13', '2019-00', '2019-02-30', '2019-02-29', '2019/03', '0999', 'March 2019'])(
    '%s fails',
    (raw) => expect(PartialDate.tryCreate(raw).errors).toEqual(['INVALID_PARTIAL_DATE']),
  );

  test('accepts leap days and the first and last supported years', () => {
    expect(PartialDate.tryCreate('2020-02-29').instance.value).toBe('2020-02-29');
    expect(PartialDate.tryCreate('1000').instance.value).toBe('1000');
    expect(PartialDate.tryCreate('9999-12-31').instance.value).toBe('9999-12-31');
  });

  test('fromStorage keeps only the stored precision', () => {
    expect(PartialDate.fromStorage('2019-03-01', 'month').instance.value).toBe('2019-03');
    expect(PartialDate.fromStorage('2019-03-05', 'year').instance.value).toBe('2019');
    expect(PartialDate.fromStorage('2019-03-05', 'day').instance.value).toBe('2019-03-05');
  });

  test('fromStorage fails on an invalid stored day', () => {
    expect(PartialDate.fromStorage('2019-02-30', 'day').errors).toEqual(['INVALID_PARTIAL_DATE']);
  });
});
