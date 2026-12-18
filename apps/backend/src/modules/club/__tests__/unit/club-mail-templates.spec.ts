import { ConfigService } from '@nestjs/config';
import { CLUB_MAIL_TEMPLATES } from '@literaclubs/club';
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
import clubMailSamples from '../../mail-samples.json';

function build(): { renderer: MailRenderer } {
  const registry = new MailTemplateRegistry();
  registry.register(
    {
      'pt-BR': ptBrTemplates as Record<string, MailTemplateCopy>,
      en: enTemplates as Record<string, MailTemplateCopy>,
      es: esTemplates as Record<string, MailTemplateCopy>,
    } as LocalizedMailTemplates,
    clubMailSamples,
  );
  const config = {
    get: (key: string) => ({ APP_URL: 'https://app.test' })[key],
  } as unknown as ConfigService;
  return { renderer: new MailRenderer(config, registry) };
}

describe('club mail templates', () => {
  const cases = APP_LOCALES.flatMap((locale) =>
    Object.values(CLUB_MAIL_TEMPLATES).map(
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
        params: clubMailSamples[template],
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
    expect(Object.keys(clubMailSamples).sort()).toEqual(
      Object.values(CLUB_MAIL_TEMPLATES).sort(),
    );
  });

  test('the approval shows the default JPEG cover with the club name as alt', () => {
    const rendered = build().renderer.render({
      to: 'a@b.co',
      template: CLUB_MAIL_TEMPLATES.JOIN_REQUEST_APPROVED,
      locale: 'pt-BR',
      params: clubMailSamples['club.joinRequestApproved'],
    });

    expect(rendered.instance.html).toContain(
      '<img src="http://localhost:3000/images/club-cover-default.jpg"',
    );
    expect(rendered.instance.html).toContain(
      'alt="Capa do clube Leituras de Domingo: clássicos brasileiros"',
    );
  });
});
