import { Injectable } from '@nestjs/common';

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

/** Holds mail templates registered at boot by each owning module; rejects duplicate keys. */
@Injectable()
export class MailTemplateRegistry {
  private readonly templates = new Map<string, MailTemplateCopy>();

  register(entries: Record<string, MailTemplateCopy>): void {
    const keys = Object.keys(entries);
    for (const key of keys) {
      if (this.templates.has(key)) {
        throw new Error(`Mail template "${key}" is already registered.`);
      }
    }
    for (const key of keys) {
      this.templates.set(key, entries[key]);
    }
  }

  get(key: string): MailTemplateCopy | undefined {
    return this.templates.get(key);
  }

  has(key: string): boolean {
    return this.templates.has(key);
  }
}
