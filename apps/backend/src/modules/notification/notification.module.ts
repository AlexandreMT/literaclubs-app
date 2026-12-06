import { Module } from '@nestjs/common';
import { MailTemplateRegistry } from './provider/mail-template-registry.provider';
import { SmtpMailSender } from './provider/smtp-mail-sender.provider';

@Module({
  providers: [MailTemplateRegistry, SmtpMailSender],
  exports: [MailTemplateRegistry, SmtpMailSender],
})
export class NotificationModule {}
