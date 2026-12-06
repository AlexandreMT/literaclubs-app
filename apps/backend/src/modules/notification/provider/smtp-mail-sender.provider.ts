import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailMessage, MailSenderProvider } from '@literaclubs/notification';
import { Result } from '@literaclubs/shared';
import { createTransport, Transporter } from 'nodemailer';
import { describeFailure } from '../../../shared/errors/describe-failure';
import { MailTemplateRegistry } from './mail-template-registry.provider';

const SMTP_TIMEOUT_MS = 10_000;

export const MAIL_TEMPLATE_NOT_FOUND = 'MAIL_TEMPLATE_NOT_FOUND';
export const MAIL_SEND_FAILED = 'MAIL_SEND_FAILED';
export const MAIL_TEMPLATE_PARAM_MISSING = 'MAIL_TEMPLATE_PARAM_MISSING';

export interface RenderedMail {
  subject: string;
  text: string;
  html: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function requireSetting(configService: ConfigService, name: string): string {
  const value = configService.get<string>(name);
  if (!value) {
    throw new Error(
      `${name} is missing or empty. Set ${name} in apps/backend/.env; see apps/backend/.env.example for the expected value.`,
    );
  }
  return value;
}

/** Sends e-mail through SMTP (Mailpit in development); each owning module registers its copy in MailTemplateRegistry. */
@Injectable()
export class SmtpMailSender implements MailSenderProvider {
  private readonly logger = new Logger(SmtpMailSender.name);
  private readonly transport: Transporter;
  private readonly from: string;

  constructor(
    configService: ConfigService,
    private readonly templates: MailTemplateRegistry,
  ) {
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

  render(message: MailMessage): Result<RenderedMail> {
    const template = this.templates.get(message.template);
    if (!template) return Result.fail(MAIL_TEMPLATE_NOT_FOUND);
    let missing = false;
    const fill = (text: string): string =>
      text.replace(/\{(\w+)\}/g, (_match, key: string) => {
        const value = message.params[key];
        if (value === undefined) missing = true;
        return value ?? '';
      });

    const subject = fill(template.subject);
    const paragraphs = template.paragraphs.map(fill);
    const action = template.action
      ? { label: fill(template.action.label), url: fill(template.action.url) }
      : undefined;
    if (missing) return Result.fail(MAIL_TEMPLATE_PARAM_MISSING);

    const text = [
      ...paragraphs,
      ...(action ? [`${action.label}: ${action.url}`] : []),
    ].join('\n\n');
    const html = [
      ...paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`),
      ...(action
        ? [
            `<p><a href="${escapeHtml(action.url)}">${escapeHtml(action.label)}</a></p>`,
          ]
        : []),
    ].join('\n');
    return Result.ok({ subject, text, html });
  }

  async send(message: MailMessage): Promise<Result<void>> {
    const rendered = this.render(message);
    if (rendered.isFailure) return Result.fail(rendered.errors);
    const { subject, text, html } = rendered.instance;
    try {
      await this.transport.sendMail({
        from: this.from,
        to: message.to,
        subject,
        text,
        html,
      });
      return Result.ok();
    } catch (error: unknown) {
      // The error message can quote the recipient, and the template key can reveal a private branch,
      // so only a fixed message with the failure's kind and code is logged.
      this.logger.error(`Could not send mail: ${describeFailure(error)}`);
      return Result.fail(MAIL_SEND_FAILED);
    }
  }
}
