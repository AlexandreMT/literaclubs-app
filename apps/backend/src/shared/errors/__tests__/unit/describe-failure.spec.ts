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
    expect(describeFailure(null)).toBe('unknown error');
    expect(describeFailure({ message: 'x' })).toBe('unknown error');
  });

  test('answers the kind and code of a plain object, as pg-boss emits them', () => {
    expect(
      describeFailure({ name: 'error', code: '42P01', message: 'm' }),
    ).toBe('error 42P01');
    expect(describeFailure({ code: 'ECONNREFUSED' })).toBe('ECONNREFUSED');
    expect(describeFailure({ name: 'AggregateError' })).toBe('AggregateError');
  });

  test('never prints the message or the stack of a plain object', () => {
    const text = describeFailure({
      name: 'error',
      code: 'ECONNRESET',
      message: 'could not deliver to a@b.co',
      stack: 'at a@b.co',
      queue: 'mail.send',
    });
    expect(text).toBe('error ECONNRESET');
    expect(text).not.toContain('a@b.co');
  });
});
