import { Inject, Injectable, Logger } from '@nestjs/common';
import { MailMessage, MailSenderProvider } from '@literaclubs/notification';
import { Result } from '@literaclubs/shared';
import { describeFailure } from '../../../shared/errors/describe-failure';
import {
  JOB_QUEUE,
  type EnqueueOptions,
  type JobQueueProvider,
} from '../../../shared/queue';
import { MailRenderer } from './mail-renderer.provider';

export const MAIL_SEND_QUEUE = 'mail.send';
export const MAIL_SEND_FAILED = 'MAIL_SEND_FAILED';

/** 6 attempts, the wait growing from 30 seconds (about 30 minutes in all), dropped after 24 hours. */
export const MAIL_SEND_JOB_OPTIONS: EnqueueOptions = {
  attempts: 6,
  retryDelaySeconds: 30,
  retryBackoff: true,
  expiresInSeconds: 24 * 60 * 60,
};

/** Checks a mail renders, then queues it for delivery; `ok` means accepted, not delivered. */
@Injectable()
export class QueuedMailSender implements MailSenderProvider {
  private readonly logger = new Logger(QueuedMailSender.name);

  constructor(
    private readonly renderer: MailRenderer,
    @Inject(JOB_QUEUE) private readonly queue: JobQueueProvider,
  ) {}

  async send(message: MailMessage): Promise<Result<void>> {
    const rendered = this.renderer.render(message);
    if (rendered.isFailure) return Result.fail(rendered.errors);
    const queued = await this.queue.enqueue<MailMessage>(
      MAIL_SEND_QUEUE,
      { to: message.to, template: message.template, params: message.params },
      MAIL_SEND_JOB_OPTIONS,
    );
    if (queued.isFailure) {
      // A fixed message with error codes only: the recipient and the template key never reach the log.
      this.logger.error(`Could not queue mail: ${queued.errors.join(', ')}`);
      return Result.fail(MAIL_SEND_FAILED);
    }
    return Result.ok();
  }
}
