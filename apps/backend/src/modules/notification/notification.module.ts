import { Module } from '@nestjs/common';
import { SmtpMailSender } from './provider/smtp-mail-sender.provider';

@Module({
  providers: [SmtpMailSender],
  exports: [SmtpMailSender],
})
export class NotificationModule {}
