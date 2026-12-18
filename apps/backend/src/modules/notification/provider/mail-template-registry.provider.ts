import { Injectable } from '@nestjs/common';
import { APP_LOCALES, type AppLocaleCode } from '@literaclubs/shared';

/**
 * One e-mail's copy, laid out by `renderMailHtml` (`mail-layout.provider.ts`). Every string may carry
 * `{param}` placeholders; `{appUrl}` is always available (from `APP_URL`).
 */
export interface MailTemplateCopy {
  subject: string;
  /** The hidden line that inbox lists show after the subject. */
  preheader: string;
  /** Small caps label above the title ("Sua conta", "Segurança"). */
  overline: string;
  title: string;
  greeting?: string;
  paragraphs: string[];
  /** `security` draws the thin red rule on the card and the overline in red. */
  tone?: 'default' | 'security';
  /** A paragraph set apart by a red rule ("Não foi você?"); for security notices. */
  alert?: string;
  action?: { label: string; url: string };
  /** A sentence ending in a text link, under the button. */
  secondary?: { text: string; label: string; url: string };
  /** A muted closing line under a rule ("Se não foi você, ignore…"). */
  after?: string;
  /** A banner image above the card body: JPEG or PNG, never WebP; `alt` shows while images are blocked. */
  cover?: { url: string; alt: string };
  /** Why the person received it, first line of the footer. */
  footer: string;
}

export type LocalizedMailTemplates = Record<
  AppLocaleCode,
  Record<string, MailTemplateCopy>
>;

/** Holds mail templates registered at boot by each owning module across all `APP_LOCALES`; rejects missing locales or duplicate keys. */
@Injectable()
export class MailTemplateRegistry {
  private readonly templates = new Map<
    string,
    Record<AppLocaleCode, MailTemplateCopy>
  >();
  private readonly sampleParams = new Map<string, Record<string, string>>();

  /**
   * `samples` gives every entry the params it renders with (used to preview the templates);
   * an entry without one, a sample naming no entry, or missing/divergent locales are caught at boot.
   */
  register(
    localizedEntries: LocalizedMailTemplates,
    samples: Record<string, Record<string, string>>,
  ): void {
    for (const locale of APP_LOCALES) {
      if (
        !localizedEntries ||
        !(locale in localizedEntries) ||
        !localizedEntries[locale]
      ) {
        throw new Error(
          `Mail template registration is missing locale "${locale}".`,
        );
      }
    }

    const baseLocale = APP_LOCALES[0];
    const keys = Object.keys(localizedEntries[baseLocale]);
    const sortedBaseKeys = [...keys].sort();

    for (const locale of APP_LOCALES) {
      const localeKeys = Object.keys(localizedEntries[locale]).sort();
      if (
        localeKeys.length !== sortedBaseKeys.length ||
        localeKeys.some((key, index) => key !== sortedBaseKeys[index])
      ) {
        throw new Error(
          `Mail template keys for locale "${locale}" do not match "${baseLocale}".`,
        );
      }
    }

    for (const key of keys) {
      if (this.templates.has(key)) {
        throw new Error(`Mail template "${key}" is already registered.`);
      }
      if (!(key in samples)) {
        throw new Error(`Mail template "${key}" has no sample params.`);
      }
    }
    for (const key of Object.keys(samples)) {
      if (!(key in localizedEntries[baseLocale])) {
        throw new Error(`Sample params for unknown mail template "${key}".`);
      }
    }

    for (const key of keys) {
      const byLocale = Object.fromEntries(
        APP_LOCALES.map((locale) => [locale, localizedEntries[locale][key]]),
      ) as Record<AppLocaleCode, MailTemplateCopy>;
      this.templates.set(key, byLocale);
      this.sampleParams.set(key, samples[key]);
    }
  }

  get(key: string, locale: AppLocaleCode): MailTemplateCopy | undefined {
    return this.templates.get(key)?.[locale];
  }

  has(key: string): boolean {
    return this.templates.has(key);
  }

  /** Every registered template with its sample params, in registration order. */
  samples(): Array<{ template: string; params: Record<string, string> }> {
    return [...this.sampleParams].map(([template, params]) => ({
      template,
      params,
    }));
  }
}
