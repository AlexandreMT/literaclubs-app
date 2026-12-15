import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PgBoss } from 'pg-boss';
import type { JobWithMetadata, SendOptions } from 'pg-boss';
import { Result } from '@literaclubs/shared';
import { describeFailure } from '../errors/describe-failure';
import type {
  EnqueueOptions,
  JobHandler,
  JobQueueProvider,
} from './job-queue.provider';
import { resolveQueueConnectionString } from './queue-connection.config';

export const DEAD_LETTER_SUFFIX = '.dead';
export const DEAD_LETTER_RETENTION_SECONDS = 7 * 24 * 60 * 60;
export const PGBOSS_SCHEMA = 'pgboss';
export const STOP_TIMEOUT_MS = 10_000;
export const JOB_QUEUE_UNAVAILABLE = 'JOB_QUEUE_UNAVAILABLE';

/**
 * The durable job queue on Postgres (schema `pgboss`, outside Prisma). The only file that imports
 * pg-boss. Logs name only the job id, the queue and `describeFailure`: a payload or an error
 * message can quote a recipient.
 */
@Injectable()
export class PgBossJobQueue
  implements JobQueueProvider, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PgBossJobQueue.name);
  private boss: PgBoss | null = null;
  private stopping: Promise<void> | null = null;
  private readonly queues = new Map<string, Promise<void>>();

  constructor(private readonly configService: ConfigService) {}

  async onModuleInit(): Promise<void> {
    const boss = new PgBoss({
      connectionString: resolveQueueConnectionString(this.configService),
      schema: PGBOSS_SCHEMA,
    });
    boss.on('error', (error) =>
      this.logger.error(`Job queue error: ${describeFailure(error)}`),
    );
    try {
      await boss.start();
    } catch (error: unknown) {
      await boss.stop({ graceful: false }).catch(() => undefined);
      throw new Error(
        `Job queue could not start (QUEUE_DATABASE_URL or DATABASE_URL): ${describeFailure(error)}`,
      );
    }
    this.boss = boss;
  }

  async onModuleDestroy(): Promise<void> {
    const boss = this.boss;
    if (!boss) return;
    // Idempotent: a second call waits for the same stop. The boss stays set until stop() resolves,
    // so `enqueue` keeps working while the jobs in flight drain (the HTTP server is still open).
    this.stopping ??= (async () => {
      try {
        // stop() resolves after the jobs in flight settle (or the timeout fails them for a retry).
        await boss.stop({ graceful: true, timeout: STOP_TIMEOUT_MS });
      } finally {
        this.boss = null;
      }
    })();
    await this.stopping;
  }

  async enqueue<T extends object>(
    queue: string,
    payload: T,
    options: EnqueueOptions = {},
  ): Promise<Result<string | null>> {
    const boss = this.boss;
    if (!boss) return Result.fail(JOB_QUEUE_UNAVAILABLE);
    return Result.tryAsync<string | null>(async () => {
      try {
        await this.ensureQueue(boss, queue);
        return await boss.send(queue, payload, this.sendOptions(options));
      } catch (error: unknown) {
        this.logger.warn(
          `Enqueue on ${queue} failed: ${describeFailure(error)}`,
        );
        throw JOB_QUEUE_UNAVAILABLE;
      }
    });
  }

  async work<T extends object>(
    queue: string,
    handler: JobHandler<T>,
  ): Promise<Result<void>> {
    const boss = this.boss;
    // A stopping queue takes no new worker.
    if (!boss || this.stopping) return Result.fail(JOB_QUEUE_UNAVAILABLE);
    return Result.tryAsync(async () => {
      try {
        await this.ensureQueue(boss, queue);
        await boss.work(
          queue,
          { batchSize: 1, includeMetadata: true },
          async (jobs: JobWithMetadata<T>[]) => {
            for (const job of jobs) await this.run(boss, queue, job, handler);
          },
        );
      } catch (error: unknown) {
        this.logger.warn(
          `Worker on ${queue} failed to start: ${describeFailure(error)}`,
        );
        throw JOB_QUEUE_UNAVAILABLE;
      }
    });
  }

  private async run<T extends object>(
    boss: PgBoss,
    queue: string,
    job: JobWithMetadata<T>,
    handler: JobHandler<T>,
  ): Promise<void> {
    try {
      await handler({ id: job.id, payload: job.data });
    } catch (error: unknown) {
      if (job.retryCount >= job.retryLimit) {
        this.logger.error(
          `Job ${job.id} on ${queue} failed for good, moved to ${queue}${DEAD_LETTER_SUFFIX}: ${describeFailure(error)}`,
        );
      } else {
        this.logger.warn(
          `Job ${job.id} on ${queue} failed, will retry: ${describeFailure(error)}`,
        );
      }
      throw error;
    }
    // The work is done: a failed delete must not fail the job (a retry would repeat it). pg-boss
    // then completes the job and its queue's deleteAfterSeconds removes it later.
    try {
      await boss.deleteJob(queue, job.id);
    } catch (error: unknown) {
      this.logger.warn(
        `Job ${job.id} on ${queue} done, but could not be deleted: ${describeFailure(error)}`,
      );
    }
  }

  /** Creates the queue and its dead-letter queue once per process; an existing queue is kept. */
  private ensureQueue(boss: PgBoss, queue: string): Promise<void> {
    let ready = this.queues.get(queue);
    if (!ready) {
      ready = this.createQueues(boss, queue);
      this.queues.set(queue, ready);
      ready.catch(() => this.queues.delete(queue));
    }
    return ready;
  }

  // pg-boss creates a queue with INSERT ... ON CONFLICT DO NOTHING: these options apply only when the
  // queue is first created. Changing them later needs `updateQueue` (deferred to the worker split).
  private async createQueues(boss: PgBoss, queue: string): Promise<void> {
    const deadLetter = `${queue}${DEAD_LETTER_SUFFIX}`;
    await boss.createQueue(deadLetter, {
      retentionSeconds: DEAD_LETTER_RETENTION_SECONDS,
    });
    await boss.createQueue(queue, {
      deadLetter,
      deleteAfterSeconds: DEAD_LETTER_RETENTION_SECONDS,
    });
  }

  private sendOptions(options: EnqueueOptions): SendOptions {
    const sendOptions: SendOptions = {};
    if (options.attempts !== undefined)
      sendOptions.retryLimit = Math.max(0, options.attempts - 1);
    if (options.retryDelaySeconds !== undefined)
      sendOptions.retryDelay = options.retryDelaySeconds;
    if (options.retryBackoff !== undefined)
      sendOptions.retryBackoff = options.retryBackoff;
    if (options.expiresInSeconds !== undefined)
      sendOptions.retentionSeconds = options.expiresInSeconds;
    if (options.singleton) {
      sendOptions.singletonKey = options.singleton.key;
      sendOptions.singletonSeconds = options.singleton.seconds;
    }
    if (options.startAfterSeconds !== undefined)
      sendOptions.startAfter = options.startAfterSeconds;
    return sendOptions;
  }
}
