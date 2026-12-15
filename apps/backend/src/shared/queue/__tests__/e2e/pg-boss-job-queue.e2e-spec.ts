import 'dotenv/config';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import {
  DEAD_LETTER_SUFFIX,
  PGBOSS_SCHEMA,
  PgBossJobQueue,
} from '../../pg-boss-job-queue.provider';
import { resolveQueueConnectionString } from '../../queue-connection.config';
import type { QueuedJob } from '../../job-queue.provider';

// Needs Postgres (npm --workspace apps/backend run db:start). Each test works on its own queue,
// named test.<uuid>, and deletes that queue, its dead-letter queue and their jobs afterwards.
const POLL_DEADLINE_MS = 15_000;

async function until(
  check: () => Promise<boolean> | boolean,
  deadlineMs = POLL_DEADLINE_MS,
): Promise<void> {
  const deadline = Date.now() + deadlineMs;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error('condition not met in time');
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

describe('PgBossJobQueue (e2e)', () => {
  const env = new ConfigService(process.env);
  const db = new Client({
    connectionString: resolveQueueConnectionString(env),
  });
  let queue: string;
  let adapters: PgBossJobQueue[];

  const start = async (
    config: ConfigService = env,
  ): Promise<PgBossJobQueue> => {
    const adapter = new PgBossJobQueue(config);
    adapters.push(adapter);
    await adapter.onModuleInit();
    return adapter;
  };

  const jobRows = async (
    where: string,
    values: unknown[],
  ): Promise<{ id: string; data: unknown }[]> =>
    (
      await db.query<{ id: string; data: unknown }>(
        `select id, data from ${PGBOSS_SCHEMA}.job where ${where}`,
        values,
      )
    ).rows;

  beforeAll(async () => {
    await db.connect();
  });

  afterAll(async () => {
    await db.end();
  });

  beforeEach(() => {
    queue = `test.${randomUUID()}`;
    adapters = [];
  });

  afterEach(async () => {
    jest.restoreAllMocks();
    await Promise.all(adapters.map((adapter) => adapter.onModuleDestroy()));
    const dead = `${queue}${DEAD_LETTER_SUFFIX}`;
    await db.query(`delete from ${PGBOSS_SCHEMA}.job where name = any($1)`, [
      [queue, dead],
    ]);
    await db.query(`delete from ${PGBOSS_SCHEMA}.queue where name = $1`, [
      queue,
    ]);
    await db.query(`delete from ${PGBOSS_SCHEMA}.queue where name = $1`, [
      dead,
    ]);
  });

  test('delivers the payload and deletes the job once the handler resolves', async () => {
    const adapter = await start();
    const received: QueuedJob<{ n: number }>[] = [];
    let settled = false;

    const enqueued = await adapter.enqueue(queue, { n: 1 });
    expect(enqueued.isOk).toBe(true);
    const id = enqueued.instance as string;
    expect(typeof id).toBe('string');

    const worked = await adapter.work<{ n: number }>(queue, async (job) => {
      received.push(job);
      settled = true;
    });
    expect(worked.isOk).toBe(true);

    await until(() => settled);
    expect(received).toEqual([{ id, payload: { n: 1 } }]);
    await until(async () => (await jobRows('id = $1', [id])).length === 0);
  });

  test('retries a throwing handler, then moves the job to the dead-letter queue with one error log', async () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    const error = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const adapter = await start();
    const dead = `${queue}${DEAD_LETTER_SUFFIX}`;
    let calls = 0;

    const enqueued = await adapter.enqueue(
      queue,
      { to: 'leak@b.co' },
      { attempts: 2, retryDelaySeconds: 1 },
    );
    const id = enqueued.instance as string;
    await adapter.work(queue, async () => {
      calls += 1;
      throw Object.assign(new Error('to leak@b.co'), {
        code: 'ECONNREFUSED',
      });
    });

    await until(async () => (await jobRows('name = $1', [dead])).length === 1);
    expect(calls).toBe(2);
    expect((await jobRows('name = $1', [dead]))[0].data).toEqual({
      to: 'leak@b.co',
    });

    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
    for (const message of [warn.mock.calls[0][0], error.mock.calls[0][0]]) {
      expect(message).toEqual(expect.stringContaining(id));
      expect(message).toEqual(expect.stringContaining(queue));
      expect(message).toEqual(expect.stringContaining('Error ECONNREFUSED'));
      expect(message).not.toEqual(expect.stringContaining('leak@b.co'));
    }
  });

  test('drops a second singleton job in the window', async () => {
    const adapter = await start();
    const options = { singleton: { key: 'k', seconds: 60 } };

    const first = await adapter.enqueue(queue, {}, options);
    const second = await adapter.enqueue(queue, {}, options);

    expect(first.isOk).toBe(true);
    expect(typeof first.instance).toBe('string');
    expect(second.isOk).toBe(true);
    expect(second.instance).toBeNull();
  });

  test('a second instance boots against existing queues', async () => {
    const first = await start();
    const second = await start();

    expect((await first.work(queue, async () => undefined)).isOk).toBe(true);
    expect((await second.work(queue, async () => undefined)).isOk).toBe(true);
  });

  test('shutdown waits for the job in flight', async () => {
    const adapter = await start();
    let started = false;
    let done = false;

    await adapter.enqueue(queue, {});
    await adapter.work(queue, async () => {
      started = true;
      await new Promise((resolve) => setTimeout(resolve, 500));
      done = true;
    });

    await until(() => started);
    await adapter.onModuleDestroy();
    expect(done).toBe(true);
  });

  test('enqueue keeps working while a graceful stop drains the job in flight', async () => {
    const adapter = await start();
    let started = false;

    await adapter.enqueue(queue, {});
    await adapter.work(queue, async () => {
      started = true;
      await new Promise((resolve) => setTimeout(resolve, 800));
    });
    await until(() => started);

    const stopping = adapter.onModuleDestroy();
    const second = adapter.onModuleDestroy();
    const duringDrain = await adapter.enqueue(queue, { n: 2 });
    const lateWorker = await adapter.work(queue, async () => undefined);
    await Promise.all([stopping, second]);

    expect(duringDrain.isOk).toBe(true);
    expect(typeof duringDrain.instance).toBe('string');
    expect(lateWorker.isFailure).toBe(true);
    expect((await adapter.enqueue(queue, {})).errors).toEqual([
      'JOB_QUEUE_UNAVAILABLE',
    ]);
  });

  test('enqueue fails with a Result, not a throw, when the database is unreachable', async () => {
    const unreachable = new ConfigService({
      ...process.env,
      QUEUE_DATABASE_URL: 'postgresql://docker:docker@localhost:1/docker',
    });
    const errorLog = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);

    await expect(start(unreachable)).rejects.toThrow(/QUEUE_DATABASE_URL/);

    const neverStarted = new PgBossJobQueue(unreachable);
    const enqueued = await neverStarted.enqueue(queue, { n: 1 });
    expect(enqueued.isFailure).toBe(true);
    expect(enqueued.errors).toEqual(['JOB_QUEUE_UNAVAILABLE']);
    errorLog.mockRestore();
  });
});
