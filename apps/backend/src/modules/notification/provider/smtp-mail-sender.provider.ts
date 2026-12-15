import { Injectable, Logger } from '@nestjs/common';
import { MailMessage, MailSenderProvider } from '@literaclubs/notification';
import { Result } from '@literaclubs/shared';
import { describeFailure } from '../../../shared/errors/describe-failure';
import { MailRenderer } from './mail-renderer.provider';
import { SmtpMailTransport } from './smtp-mail-transport.provider';

export const MAIL_SEND_FAILED = 'MAIL_SEND_FAILED';

/** Renders a mail and delivers it through SMTP right away. */
@Injectable()
export class SmtpMailSender implements MailSenderProvider {
  private readonly logger = new Logger(SmtpMailSender.name);

  constructor(
    private readonly renderer: MailRenderer,
    private readonly transport: SmtpMailTransport,
  ) {}

  async send(message: MailMessage): Promise<Result<void>> {
    const rendered = this.renderer.render(message);
    if (rendered.isFailure) return Result.fail(rendered.errors);
    try {
      await this.transport.deliver(message.to, rendered.instance);
      return Result.ok();
    } catch (error: unknown) {
      // The error message can quote the recipient, and the template key can reveal a private branch,
      // so only a fixed message with the failure's kind and code is logged.
      this.logger.error(`Could not send mail: ${describeFailure(error)}`);
      return Result.fail(MAIL_SEND_FAILED);
    }
  }
}
