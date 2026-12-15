import 'dotenv/config';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { AppModule } from '../../app.module';
import {
  DEAD_LETTER_SUFFIX,
  JOB_QUEUE,
  PGBOSS_SCHEMA,
  resolveQueueConnectionString,
} from '../../shared/queue';
import type { JobQueueProvider } from '../../shared/queue';

// The whole app, as main.ts boots it: closing it (what a shutdown signal does with
// enableShutdownHooks) waits for the job in flight. Needs Postgres.
describe('App shutdown (e2e)', () => {
  const queue = `test.${randomUUID()}`;
  const db = new Client({
    connectionString: resolveQueueConnectionString(
      new ConfigService(process.env),
    ),
  });

  afterAll(async () => {
    await db.connect();
    const dead = `${queue}${DEAD_LETTER_SUFFIX}`;
    await db.query(`delete from ${PGBOSS_SCHEMA}.job where name = any($1)`, [
      [queue, dead],
    ]);
    for (const name of [queue, dead]) {
      await db.query(`delete from ${PGBOSS_SCHEMA}.queue where name = $1`, [
        name,
      ]);
    }
    await db.end();
  });

  test('closing the app waits for the job in flight', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();
    const jobQueue = app.get<JobQueueProvider>(JOB_QUEUE);
    let started = false;
    let done = false;

    expect((await jobQueue.enqueue(queue, {})).isOk).toBe(true);
    await jobQueue.work(queue, async () => {
      started = true;
      await new Promise((resolve) => setTimeout(resolve, 500));
      done = true;
    });
    const deadline = Date.now() + 15_000;
    while (!started) {
      if (Date.now() > deadline) throw new Error('job never started');
      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    await app.close();
    expect(done).toBe(true);
  });
});
