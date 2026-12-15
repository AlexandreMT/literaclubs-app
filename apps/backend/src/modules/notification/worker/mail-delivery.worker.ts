import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { MailMessage } from '@literaclubs/notification';
import {
  JOB_QUEUE,
  type JobQueueProvider,
  type QueuedJob,
} from '../../../shared/queue';
import { MailRenderer } from '../provider/mail-renderer.provider';
import { MAIL_SEND_QUEUE } from '../provider/queued-mail-sender.provider';
import { SmtpMailTransport } from '../provider/smtp-mail-transport.provider';

/** Consumes the mail queue: renders each job with the template registered now and sends it over SMTP. */
@Injectable()
export class MailDeliveryWorker implements OnApplicationBootstrap {
  private readonly logger = new Logger(MailDeliveryWorker.name);

  constructor(
    private readonly renderer: MailRenderer,
    private readonly transport: SmtpMailTransport,
    @Inject(JOB_QUEUE) private readonly queue: JobQueueProvider,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const registered = await this.queue.work<MailMessage>(
      MAIL_SEND_QUEUE,
      (job) => this.deliver(job),
    );
    if (registered.isFailure) {
      throw new Error(
        `Mail delivery worker could not start: ${registered.errors.join(', ')}`,
      );
    }
  }

  /** A transport error is rethrown unchanged: the queue retries the job and logs the failure. */
  async deliver(job: QueuedJob<MailMessage>): Promise<void> {
    const rendered = this.renderer.render(job.payload);
    if (rendered.isFailure) {
      // The template was removed or renamed after the job was queued; retrying cannot help.
      // Only the job id and the error code are logged, never the recipient or the template key.
      this.logger.error(
        `Mail job ${job.id} dropped: ${rendered.errors.join(', ')}`,
      );
      return;
    }
    await this.transport.deliver(job.payload.to, rendered.instance);
  }
}
