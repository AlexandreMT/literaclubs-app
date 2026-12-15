import { ConfigService } from '@nestjs/config';
import { CLUB_MAIL_TEMPLATES } from '@literaclubs/club';
import {
  MailRenderer,
  MailTemplateRegistry,
  type MailTemplateCopy,
} from '../../../notification';
import clubMailTemplates from '../../messages/pt-BR.json';
import clubMailSamples from '../../mail-samples.json';

function build(): { renderer: MailRenderer } {
  const registry = new MailTemplateRegistry();
  registry.register(
    clubMailTemplates as Record<string, MailTemplateCopy>,
    clubMailSamples,
  );
  const config = {
    get: (key: string) => ({ APP_URL: 'https://app.test' })[key],
  } as unknown as ConfigService;
  return { renderer: new MailRenderer(config, registry) };
}

describe('club mail templates', () => {
  test.each(Object.values(CLUB_MAIL_TEMPLATES))(
    '%s renders with its samples and leaves no {param}',
    (template) => {
      const rendered = build().renderer.render({
        to: 'a@b.co',
        template,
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
