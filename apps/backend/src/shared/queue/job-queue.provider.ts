import type { Result } from '@literaclubs/shared';

export const JOB_QUEUE = Symbol('JOB_QUEUE');

export interface EnqueueOptions {
  /** Total tries, the first included. */
  attempts?: number;
  /** Wait before the first retry. */
  retryDelaySeconds?: number;
  /** The wait grows between retries. */
  retryBackoff?: boolean;
  /** A job not delivered this long after enqueue is dropped. */
  expiresInSeconds?: number;
  /** At most one job per key in the window. */
  singleton?: { key: string; seconds: number };
  startAfterSeconds?: number;
}

export interface QueuedJob<T> {
  id: string;
  payload: T;
}

/** The handler throws to fail the attempt; the queue retries it per the job's options. */
export type JobHandler<T> = (job: QueuedJob<T>) => Promise<void>;

/** A durable job queue. Backend infrastructure: no use case in modules/* knows it exists. */
export interface JobQueueProvider {
  /** The job id, or null when a singleton job with the same key is already in its window. */
  enqueue<T extends object>(
    queue: string,
    payload: T,
    options?: EnqueueOptions,
  ): Promise<Result<string | null>>;
  work<T extends object>(
    queue: string,
    handler: JobHandler<T>,
  ): Promise<Result<void>>;
}
