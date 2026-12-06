import { Injectable } from '@nestjs/common';

export interface MailTemplateCopy {
  subject: string;
  paragraphs: string[];
  action?: { label: string; url: string };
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
