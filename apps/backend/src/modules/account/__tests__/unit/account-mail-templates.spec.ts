import { ConfigService } from '@nestjs/config';
import { ACCOUNT_MAIL_TEMPLATES } from '@literaclubs/account';
import {
  MailRenderer,
  MailTemplateRegistry,
  type MailTemplateCopy,
} from '../../../notification';
import accountMailTemplates from '../../messages/pt-BR.json';
import accountMailSamples from '../../mail-samples.json';

function build(): { renderer: MailRenderer } {
  const registry = new MailTemplateRegistry();
  registry.register(
    accountMailTemplates as Record<string, MailTemplateCopy>,
    accountMailSamples,
  );
  const config = {
    get: (key: string) => ({ APP_URL: 'https://app.test' })[key],
  } as unknown as ConfigService;
  return { renderer: new MailRenderer(config, registry) };
}

describe('account mail templates', () => {
  test.each(Object.values(ACCOUNT_MAIL_TEMPLATES))(
    '%s renders with its samples and leaves no {param}',
    (template) => {
      const rendered = build().renderer.render({
        to: 'a@b.co',
        template,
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
      params: accountMailSamples['account.emailVerification'],
    });

    expect(rendered.instance.html).toContain('https://app.test/clubs');
    expect(rendered.instance.html).toContain('Encontrar um clube');
  });
});
