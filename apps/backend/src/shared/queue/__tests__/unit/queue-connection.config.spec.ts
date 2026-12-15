import { ConfigService } from '@nestjs/config';
import { resolveQueueConnectionString } from '../../queue-connection.config';

function config(values: Record<string, string>): ConfigService {
  return { get: (key: string) => values[key] } as unknown as ConfigService;
}

describe('resolveQueueConnectionString', () => {
  test('uses QUEUE_DATABASE_URL when set', () =>
    expect(
      resolveQueueConnectionString(
        config({
          QUEUE_DATABASE_URL: 'postgresql://q@h/db',
          DATABASE_URL: 'postgresql://p@h/db?schema=public',
        }),
      ),
    ).toBe('postgresql://q@h/db'));

  test('falls back to DATABASE_URL without the Prisma schema param, keeping the others', () =>
    expect(
      resolveQueueConnectionString(
        config({
          DATABASE_URL:
            'postgresql://p@h:5432/db?schema=public&sslmode=require',
        }),
      ),
    ).toBe('postgresql://p@h:5432/db?sslmode=require'));

  test('throws naming both variables when neither is set', () =>
    expect(() => resolveQueueConnectionString(config({}))).toThrow(
      /QUEUE_DATABASE_URL.*DATABASE_URL.*\.env\.example/,
    ));
});
