import type { AppLocaleCode, Result } from '@literaclubs/shared';

export interface MailMessage {
  to: string;
  template: string;
  locale: AppLocaleCode;
  params: Record<string, string>;
}

export interface MailSenderProvider {
  send(message: MailMessage): Promise<Result<void>>;
}
