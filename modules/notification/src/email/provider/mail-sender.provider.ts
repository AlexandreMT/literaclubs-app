import type { Result } from '@literaclubs/shared';

export interface MailMessage {
  to: string;
  template: string;
  params: Record<string, string>;
}

export interface MailSenderProvider {
  send(message: MailMessage): Promise<Result<void>>;
}
