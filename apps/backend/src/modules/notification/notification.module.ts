import { Module } from '@nestjs/common';
import { MailRenderer } from './provider/mail-renderer.provider';
import { MailTemplateRegistry } from './provider/mail-template-registry.provider';
import { QueuedMailSender } from './provider/queued-mail-sender.provider';
import { SmtpMailTransport } from './provider/smtp-mail-transport.provider';
import { MailDeliveryWorker } from './worker/mail-delivery.worker';

@Module({
  providers: [
    MailTemplateRegistry,
    MailRenderer,
    SmtpMailTransport,
    QueuedMailSender,
    MailDeliveryWorker,
  ],
  exports: [MailTemplateRegistry, MailRenderer, QueuedMailSender],
})
export class NotificationModule {}
