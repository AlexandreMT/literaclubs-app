import { Result } from '@literaclubs/shared';
import type {
  EnqueueOptions,
  JobHandler,
  JobQueueProvider,
} from '../../../../../shared/queue';

/** In-memory queue: records what was enqueued and the handlers registered. */
export class FakeJobQueue implements JobQueueProvider {
  readonly enqueued: Array<{
    queue: string;
    payload: object;
    options?: EnqueueOptions;
  }> = [];
  readonly handlers = new Map<string, JobHandler<object>>();
  failing = false;

  enqueue<T extends object>(
    queue: string,
    payload: T,
    options?: EnqueueOptions,
  ): Promise<Result<string | null>> {
    if (this.failing) {
      return Promise.resolve(Result.fail('JOB_QUEUE_UNAVAILABLE'));
    }
    this.enqueued.push({ queue, payload, options });
    return Promise.resolve(Result.ok(`job-${this.enqueued.length}`));
  }

  work<T extends object>(
    queue: string,
    handler: JobHandler<T>,
  ): Promise<Result<void>> {
    if (this.failing) {
      return Promise.resolve(Result.fail('JOB_QUEUE_UNAVAILABLE'));
    }
    this.handlers.set(queue, handler as JobHandler<object>);
    return Promise.resolve(Result.ok());
  }
}
