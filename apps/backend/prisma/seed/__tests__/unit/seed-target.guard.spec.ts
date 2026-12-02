import { assertLocalSeedTarget } from '../../seed-target.guard';

describe('assertLocalSeedTarget', () => {
  const LOCAL = 'postgresql://docker:docker@localhost:5432/docker';

  test.each([LOCAL, LOCAL.replace('localhost', '127.0.0.1')])(
    'accepts %s',
    (url) => {
      expect(() => assertLocalSeedTarget({ DATABASE_URL: url })).not.toThrow();
    },
  );

  test('refuses production', () =>
    expect(() =>
      assertLocalSeedTarget({ DATABASE_URL: LOCAL, NODE_ENV: 'production' }),
    ).toThrow());

  test('refuses a remote host', () =>
    expect(() =>
      assertLocalSeedTarget({
        DATABASE_URL: LOCAL.replace('localhost', 'db.exemplo.com'),
      }),
    ).toThrow());

  test.each([
    `${LOCAL}?host=db.exemplo.com`,
    `${LOCAL}?hostaddr=10.0.0.1`,
    LOCAL.replace('localhost', 'localhost.evil.com'),
  ])('refuses %s', (url) =>
    expect(() => assertLocalSeedTarget({ DATABASE_URL: url })).toThrow(),
  );

  test('refuses a missing DATABASE_URL', () =>
    expect(() => assertLocalSeedTarget({})).toThrow());

  test('refuses an unparseable DATABASE_URL', () =>
    expect(() => assertLocalSeedTarget({ DATABASE_URL: 'nope' })).toThrow());
});
