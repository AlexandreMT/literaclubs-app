import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';
import { type RenderedMail, requireSetting } from './mail-renderer.provider';

const SMTP_TIMEOUT_MS = 10_000;

/** Delivers a rendered mail through SMTP (Mailpit in development); errors reach the caller unchanged, which logs them. */
@Injectable()
export class SmtpMailTransport {
  private readonly transport: Transporter;
  private readonly from: string;

  constructor(configService: ConfigService) {
    const host = requireSetting(configService, 'SMTP_HOST');
    this.from = requireSetting(configService, 'MAIL_FROM');
    const user = configService.get<string>('SMTP_USER');
    const pass = configService.get<string>('SMTP_PASS');
    this.transport = createTransport({
      host,
      port: Number(configService.get<string>('SMTP_PORT') || 587),
      secure: configService.get<string>('SMTP_SECURE') === 'true',
      ...(user && pass ? { auth: { user, pass } } : {}),
      connectionTimeout: SMTP_TIMEOUT_MS,
      greetingTimeout: SMTP_TIMEOUT_MS,
      socketTimeout: SMTP_TIMEOUT_MS,
    });
  }

  async deliver(to: string, mail: RenderedMail): Promise<void> {
    await this.transport.sendMail({
      from: this.from,
      to,
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    });
  }
}
