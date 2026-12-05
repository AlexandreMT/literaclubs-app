import { Result } from '@literaclubs/shared';
import { MailTemplate } from '../model/mail-template.constant';

export interface MailMessage {
  to: string;
  template: MailTemplate;
  params: Record<string, string>;
}

export interface MailSenderProvider {
  send(message: MailMessage): Promise<Result<void>>;
}
