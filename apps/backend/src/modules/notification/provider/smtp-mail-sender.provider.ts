import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailMessage, MailSenderProvider } from '@literaclubs/notification';
import { Result } from '@literaclubs/shared';
import { createTransport, Transporter } from 'nodemailer';
import copy from '../messages/pt-BR.json';

const SMTP_TIMEOUT_MS = 10_000;

export const MAIL_TEMPLATE_PARAM_MISSING = 'MAIL_TEMPLATE_PARAM_MISSING';

interface TemplateCopy {
  subject: string;
  paragraphs: string[];
  action?: { label: string; url: string };
}

export interface RenderedMail {
  subject: string;
  text: string;
  html: string;
}

const TEMPLATES: Record<string, TemplateCopy> = copy;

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

function describeFailure(error: unknown): string {
  if (!(error instanceof Error)) return 'unknown error';
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? `${error.name} ${code}` : error.name;
}

/** Sends e-mail through SMTP (Mailpit in development); the copy lives in messages/pt-BR.json. */
@Injectable()
export class SmtpMailSender implements MailSenderProvider {
  private readonly logger = new Logger(SmtpMailSender.name);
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

  render(message: MailMessage): Result<RenderedMail> {
    const template = TEMPLATES[message.template];
    if (!template) return Result.fail(MAIL_TEMPLATE_PARAM_MISSING);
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
      // The error message can quote the recipient, so only its kind and code are logged.
      this.logger.error(
        `Could not send "${message.template}": ${describeFailure(error)}`,
      );
      return Result.fail(
        error instanceof Error ? error.message : 'MAIL_SEND_FAILED',
      );
    }
  }
}
