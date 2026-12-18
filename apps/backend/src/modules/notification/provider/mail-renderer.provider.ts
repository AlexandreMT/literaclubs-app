import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailMessage } from '@literaclubs/notification';
import {
  type AppLocaleCode,
  DEFAULT_APP_LOCALE,
  resolveAppLocale,
  Result,
} from '@literaclubs/shared';
import enLayoutCopy from '../messages/en.json';
import esLayoutCopy from '../messages/es.json';
import ptBrLayoutCopy from '../messages/pt-BR.json';
import {
  type FilledMail,
  type MailLayoutCopy,
  renderMailHtml,
  renderMailText,
} from './mail-layout.provider';
import { MailTemplateRegistry } from './mail-template-registry.provider';

export const MAIL_TEMPLATE_NOT_FOUND = 'MAIL_TEMPLATE_NOT_FOUND';
export const MAIL_TEMPLATE_PARAM_MISSING = 'MAIL_TEMPLATE_PARAM_MISSING';

const LAYOUT_COPY: Record<AppLocaleCode, MailLayoutCopy> = {
  'pt-BR': ptBrLayoutCopy,
  en: enLayoutCopy,
  es: esLayoutCopy,
};

export interface RenderedMail {
  subject: string;
  text: string;
  html: string;
}

export function requireSetting(
  configService: ConfigService,
  name: string,
): string {
  const value = configService.get<string>(name);
  if (!value) {
    throw new Error(
      `${name} is missing or empty. Set ${name} in apps/backend/.env; see apps/backend/.env.example for the expected value.`,
    );
  }
  return value;
}

/** Turns a registered template and its params into subject, text and html; needs no SMTP. */
@Injectable()
export class MailRenderer {
  private readonly appUrl: string;
  private readonly supportUrl?: string;

  constructor(
    configService: ConfigService,
    private readonly templates: MailTemplateRegistry,
  ) {
    this.appUrl = requireSetting(configService, 'APP_URL').replace(/\/+$/, '');
    this.supportUrl = configService.get<string>('SUPPORT_URL') || undefined;
  }

  render(
    message: Omit<MailMessage, 'locale'> & { locale?: AppLocaleCode },
  ): Result<RenderedMail> {
    const locale = resolveAppLocale(message.locale, DEFAULT_APP_LOCALE);
    const template = this.templates.get(message.template, locale);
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
      cover: template.cover
        ? { url: fill(template.cover.url), alt: fill(template.cover.alt) }
        : undefined,
      footer: fill(template.footer),
    };
    if (missing) return Result.fail(MAIL_TEMPLATE_PARAM_MISSING);

    const links = { supportUrl: this.supportUrl };
    const layoutCopy = LAYOUT_COPY[locale];
    return Result.ok({
      subject: mail.subject,
      text: renderMailText(mail, layoutCopy, links),
      html: renderMailHtml(mail, layoutCopy, links),
    });
  }
}
