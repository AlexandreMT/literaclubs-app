import { ConfigService } from '@nestjs/config';
import { ACCOUNT_MAIL_TEMPLATES } from '@literaclubs/account';
import { APP_LOCALES } from '@literaclubs/shared';
import {
  type LocalizedMailTemplates,
  MailRenderer,
  MailTemplateRegistry,
  type MailTemplateCopy,
} from '../../../notification';
import enTemplates from '../../messages/en.json';
import esTemplates from '../../messages/es.json';
import ptBrTemplates from '../../messages/pt-BR.json';
import accountMailSamples from '../../mail-samples.json';

function build(): { renderer: MailRenderer } {
  const registry = new MailTemplateRegistry();
  registry.register(
    {
      'pt-BR': ptBrTemplates as Record<string, MailTemplateCopy>,
      en: enTemplates as Record<string, MailTemplateCopy>,
      es: esTemplates as Record<string, MailTemplateCopy>,
    } as LocalizedMailTemplates,
    accountMailSamples,
  );
  const config = {
    get: (key: string) => ({ APP_URL: 'https://app.test' })[key],
  } as unknown as ConfigService;
  return { renderer: new MailRenderer(config, registry) };
}

describe('account mail templates', () => {
  const cases = APP_LOCALES.flatMap((locale) =>
    Object.values(ACCOUNT_MAIL_TEMPLATES).map(
      (template) => [locale, template] as const,
    ),
  );

  test.each(cases)(
    '%s / %s renders with its samples, leaves no {param}, and sets <html lang>',
    (locale, template) => {
      const rendered = build().renderer.render({
        to: 'a@b.co',
        template,
        locale,
        params: accountMailSamples[template],
      });

      expect(rendered.isOk).toBe(true);
      for (const part of [
        rendered.instance.subject,
        rendered.instance.text,
        rendered.instance.html,
      ]) {
        expect(part).not.toMatch(/\{\w+\}/);
      }
      expect(rendered.instance.html).toContain(`<html lang="${locale}"`);
    },
  );

  test('every template key has a sample and nothing else', () => {
    expect(Object.keys(accountMailSamples).sort()).toEqual(
      Object.values(ACCOUNT_MAIL_TEMPLATES).sort(),
    );
  });

  test('the sign-up verification offers the clubs page as a secondary link', () => {
    const rendered = build().renderer.render({
      to: 'a@b.co',
      template: ACCOUNT_MAIL_TEMPLATES.EMAIL_VERIFICATION,
      locale: 'pt-BR',
      params: accountMailSamples['account.emailVerification'],
    });

    expect(rendered.instance.html).toContain('https://app.test/clubs');
    expect(rendered.instance.html).toContain('Encontrar um clube');
  });
});
