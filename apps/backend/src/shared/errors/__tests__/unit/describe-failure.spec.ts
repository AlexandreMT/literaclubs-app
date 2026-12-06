import { describeFailure } from '../../describe-failure';

describe('describeFailure', () => {
  test('answers the error name and its string code, never the message', () => {
    const error = Object.assign(new TypeError('rejected a@b.co'), {
      code: 'ECONNECTION',
    });
    expect(describeFailure(error)).toBe('TypeError ECONNECTION');
  });

  test('answers only the name when there is no string code', () => {
    expect(describeFailure(new RangeError('x'))).toBe('RangeError');
    expect(describeFailure(Object.assign(new Error('x'), { code: 42 }))).toBe(
      'Error',
    );
  });

  test('answers a generic text for a non-Error value', () => {
    expect(describeFailure('boom')).toBe('unknown error');
  });
});
