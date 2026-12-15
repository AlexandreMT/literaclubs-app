import { ConfigService } from '@nestjs/config';

/**
 * The queue's connection string: QUEUE_DATABASE_URL, or DATABASE_URL without Prisma's `schema`
 * parameter (pg-boss keeps its tables in its own schema). Throws so the backend refuses to start
 * without a database for the queue.
 */
export function resolveQueueConnectionString(
  configService: ConfigService,
): string {
  const queueUrl = configService.get<string>('QUEUE_DATABASE_URL');
  if (queueUrl) return queueUrl;

  const databaseUrl = configService.get<string>('DATABASE_URL');
  if (!databaseUrl) {
    throw new Error(
      'QUEUE_DATABASE_URL and DATABASE_URL are both missing or empty. ' +
        'Set DATABASE_URL in apps/backend/.env (see apps/backend/.env.example); ' +
        'QUEUE_DATABASE_URL is only needed when the queue must use another connection.',
    );
  }
  const url = new URL(databaseUrl);
  url.searchParams.delete('schema');
  return url.toString();
}
