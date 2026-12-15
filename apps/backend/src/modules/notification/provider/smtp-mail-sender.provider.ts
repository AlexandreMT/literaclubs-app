import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailMessage, MailSenderProvider } from '@literaclubs/notification';
import { Result } from '@literaclubs/shared';
import { createTransport, Transporter } from 'nodemailer';
import { describeFailure } from '../../../shared/errors/describe-failure';
import layoutCopy from '../messages/pt-BR.json';
import {
  type FilledMail,
  renderMailHtml,
  renderMailText,
} from './mail-layout.provider';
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
  private readonly appUrl: string;
  private readonly supportUrl?: string;

  constructor(
    configService: ConfigService,
    private readonly templates: MailTemplateRegistry,
  ) {
    const host = requireSetting(configService, 'SMTP_HOST');
    this.from = requireSetting(configService, 'MAIL_FROM');
    this.appUrl = requireSetting(configService, 'APP_URL').replace(/\/+$/, '');
    this.supportUrl = configService.get<string>('SUPPORT_URL') || undefined;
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
    const params: Record<string, string> = {
      appUrl: this.appUrl,
      ...message.params,
    };
    let missing = false;
    const fill = (text: string): string =>
      text.replace(/\{(\w+)\}/g, (_match, key: string) => {
        const value = params[key];
        if (value === undefined) missing = true;
        return value ?? '';
      });
    const fillOptional = (text?: string): string | undefined =>
      text === undefined ? undefined : fill(text);

    const mail: FilledMail = {
      subject: fill(template.subject),
      preheader: fill(template.preheader),
      overline: fill(template.overline),
      title: fill(template.title),
      greeting: fillOptional(template.greeting),
      paragraphs: template.paragraphs.map(fill),
      tone: template.tone ?? 'default',
      alert: fillOptional(template.alert),
      action: template.action
        ? { label: fill(template.action.label), url: fill(template.action.url) }
        : undefined,
      secondary: template.secondary
        ? {
            text: fill(template.secondary.text),
            label: fill(template.secondary.label),
            url: fill(template.secondary.url),
          }
        : undefined,
      after: fillOptional(template.after),
      footer: fill(template.footer),
    };
    if (missing) return Result.fail(MAIL_TEMPLATE_PARAM_MISSING);

    const links = { supportUrl: this.supportUrl };
    return Result.ok({
      subject: mail.subject,
      text: renderMailText(mail, layoutCopy, links),
      html: renderMailHtml(mail, layoutCopy, links),
    });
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
