import { Module } from '@nestjs/common';
import { MailRenderer } from './provider/mail-renderer.provider';
import { MailTemplateRegistry } from './provider/mail-template-registry.provider';
import { SmtpMailSender } from './provider/smtp-mail-sender.provider';
import { SmtpMailTransport } from './provider/smtp-mail-transport.provider';

@Module({
  providers: [
    MailTemplateRegistry,
    MailRenderer,
    SmtpMailTransport,
    SmtpMailSender,
  ],
  exports: [
    MailTemplateRegistry,
    MailRenderer,
    SmtpMailTransport,
    SmtpMailSender,
  ],
})
export class NotificationModule {}
