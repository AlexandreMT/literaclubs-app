import { MailMessage, MailSenderProvider, MailTemplate } from '@literaclubs/notification';
import { Result } from '@literaclubs/shared';

export class FakeMailSender implements MailSenderProvider {
  sent: MailMessage[] = [];
  failFor?: MailTemplate;

  async send(message: MailMessage): Promise<Result<void>> {
    if (this.failFor === message.template) return Result.fail('MAIL_DELIVERY_FAILED');
    this.sent.push(message);
    return Result.ok();
  }
}
