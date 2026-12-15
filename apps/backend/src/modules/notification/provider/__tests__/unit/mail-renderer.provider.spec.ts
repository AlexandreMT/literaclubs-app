import { ConfigService } from '@nestjs/config';
import {
  MailTemplateRegistry,
  type MailTemplateCopy,
} from '../../mail-template-registry.provider';
import { MailRenderer } from '../../mail-renderer.provider';

const TEST_TEMPLATES: Record<string, MailTemplateCopy> = {
  'test.notice': {
    subject: 'Aviso para {name}',
    preheader: 'Algo aconteceu, {name}',
    overline: 'Sua conta',
    title: 'Um aviso',
    paragraphs: ['Olá, {name}.', 'Algo aconteceu na sua conta.'],
    footer: 'Você recebeu este e-mail porque tem uma conta.',
  },
  'test.action': {
    subject: 'Confirme sua ação',
    preheader: 'O link vale por 24 horas.',
    overline: 'Sua conta',
    title: 'Confirme sua ação',
    paragraphs: ['Olá, {name}.', 'Use o botão abaixo para continuar.'],
    action: { label: 'Confirmar ação', url: '{link}' },
    footer: 'Você recebeu este e-mail porque pediu.',
  },
  'test.security': {
    subject: 'Aviso de segurança',
    preheader: 'Confira',
    overline: 'Segurança',
    tone: 'security',
    title: 'Sua senha foi alterada',
    paragraphs: ['Foi você?'],
    alert: 'Não foi você? Troque a senha.',
    action: { label: 'Trocar minha senha', url: '{appUrl}/profile' },
    secondary: {
      text: 'Precisa de ajuda?',
      label: 'Entrar',
      url: '{appUrl}/sign-in',
    },
    after: 'Se não foi você, ignore.',
    footer: 'Você recebeu este e-mail porque ele é o endereço da conta.',
  },
  'test.cover': {
    subject: 'Convite',
    preheader: 'Convite',
    overline: 'Clube',
    title: 'Convite',
    paragraphs: ['Olá.'],
    cover: { url: '{coverUrl}', alt: 'Capa de {clubName}' },
    footer: 'Rodapé.',
  },
};

function build(env: Record<string, string> = {}): MailRenderer {
  const values: Record<string, string> = {
    APP_URL: 'https://app.test/',
    ...env,
  };
  const registry = new MailTemplateRegistry();
  registry.register(
    TEST_TEMPLATES,
    Object.fromEntries(Object.keys(TEST_TEMPLATES).map((key) => [key, {}])),
  );
  return new MailRenderer(
    { get: (key: string) => values[key] } as unknown as ConfigService,
    registry,
  );
}

describe('MailRenderer', () => {
  test('fails with MAIL_TEMPLATE_NOT_FOUND for an unregistered template', () => {
    const result = build().render({
      to: 'a@b.co',
      template: 'unknown.template',
      params: {},
    });
    expect(result.errors).toEqual(['MAIL_TEMPLATE_NOT_FOUND']);
  });

  test('fills params into text and escapes them in html', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'test.notice',
      params: { name: '<Ana & "Bia">' },
    }).instance;
    expect(r.text).toContain('Olá, <Ana & "Bia">.');
    expect(r.html).toContain('Olá, &lt;Ana &amp; &quot;Bia&quot;&gt;.');
  });

  test('renders the action as a link in html and as label: url in text', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'test.action',
      params: { name: 'Ana', link: 'http://x/confirm?token=t%2B' },
    }).instance;
    expect(r.html).toContain('href="http://x/confirm?token=t%2B"');
    expect(r.html).toContain('Confirmar ação');
    expect(r.text).toContain('Confirmar ação: http://x/confirm?token=t%2B');
    expect(r.text).toContain('\n\n');
  });

  test('lays the mail out with the preheader, overline, title, the link also in text and the footer', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'test.action',
      params: { name: 'Ana', link: 'http://x/confirm?token=abc' },
    }).instance;
    expect(r.html).toMatch(/^<!doctype html>/);
    expect(r.html).toContain('O link vale por 24 horas.');
    expect(r.html).toContain('Sua conta');
    expect(r.html).toContain('<h1');
    expect(r.html).toContain('Se o botão não funcionar');
    // VML button, padded-cell button and the fallback link
    expect(r.html.match(/href="http:\/\/x\/confirm\?token=abc"/g)).toHaveLength(
      3,
    );
    expect(r.html).toContain('porque pediu.');
    expect(r.html).toContain('não responda');
    expect(r.html).not.toContain('#b12d29');
    expect(r.text).toContain('CONFIRME SUA AÇÃO');
    expect(r.text).toContain('Você recebeu este e-mail porque pediu.');
  });

  test('a security template gets the red rule, the alert, the secondary link and the closing line', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'test.security',
      params: {},
    }).instance;
    expect(r.html).toContain('border-top:3px solid #b12d29');
    expect(r.html).toContain('Não foi você? Troque a senha.');
    expect(r.html).toContain('Se não foi você, ignore.');
    expect(r.text).toContain('Não foi você? Troque a senha.');
    expect(r.text).toContain(
      'Precisa de ajuda? Entrar: https://app.test/sign-in',
    );
  });

  test('fills {appUrl} from APP_URL without its trailing slash', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'test.security',
      params: {},
    }).instance;
    expect(r.html).toContain('href="https://app.test/profile"');
    expect(r.text).toContain('https://app.test/profile');
  });

  test('the footer links to support only when SUPPORT_URL is set', () => {
    const message = {
      to: 'a@b.co',
      template: 'test.notice',
      params: { name: 'Ana' },
    };
    const without = build().render(message).instance;
    expect(without.html).not.toContain('Fale com o suporte');
    expect(without.text).not.toContain('Fale com o suporte');

    const withSupport = build({ SUPPORT_URL: 'https://app.test/help' }).render(
      message,
    ).instance;
    expect(withSupport.html).toContain('href="https://app.test/help"');
    expect(withSupport.text).toContain(
      'Fale com o suporte: https://app.test/help',
    );
  });

  test('"e-mail" does not break at its hyphen in html', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'test.notice',
      params: { name: 'Ana' },
    }).instance;
    expect(r.html).toContain('<span style="white-space:nowrap">e-mail</span>');
  });

  test('escapes the href value', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'test.action',
      params: { name: 'Ana', link: 'http://x/?a=1&b="2"' },
    }).instance;
    expect(r.html).toContain('href="http://x/?a=1&amp;b=&quot;2&quot;"');
  });

  test('a missing param fails with MAIL_TEMPLATE_PARAM_MISSING', () => {
    expect(
      build().render({
        to: 'a@b.co',
        template: 'test.notice',
        params: {},
      }).errors,
    ).toEqual(['MAIL_TEMPLATE_PARAM_MISSING']);
  });

  test('renders param values literally: escaped in HTML, never filled twice', () => {
    const result = build().render({
      to: 'a@b.co',
      template: 'test.notice',
      params: { name: 'Ana {link} & <b>"Bia"</b>' },
    });
    expect(result.isOk).toBe(true);
    expect(result.instance.subject).toBe(
      'Aviso para Ana {link} & <b>"Bia"</b>',
    );
    expect(result.instance.html).toContain(
      'Ana {link} &amp; &lt;b&gt;&quot;Bia&quot;&lt;/b&gt;',
    );
    expect(result.instance.html).not.toContain('<b>"Bia"</b>');
  });

  test('fills the cover url and alt, escaped in html', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'test.cover',
      params: {
        coverUrl: 'https://app.test/c.jpg?a=1&b=2',
        clubName: 'Leituras & <Clássicos> "{link}"',
      },
    });
    expect(r.isOk).toBe(true);
    expect(r.instance.html).toContain(
      'src="https://app.test/c.jpg?a=1&amp;b=2"',
    );
    expect(r.instance.html).toContain(
      'alt="Capa de Leituras &amp; &lt;Clássicos&gt; &quot;{link}&quot;"',
    );
    expect(r.instance.text).toContain(
      '[Capa de Leituras & <Clássicos> "{link}"]',
    );
  });

  test('a cover param that is missing fails with MAIL_TEMPLATE_PARAM_MISSING', () => {
    expect(
      build().render({
        to: 'a@b.co',
        template: 'test.cover',
        params: { clubName: 'Leituras' },
      }).errors,
    ).toEqual(['MAIL_TEMPLATE_PARAM_MISSING']);
  });

  test('construction throws when APP_URL is missing', () => {
    expect(() => build({ APP_URL: '' })).toThrow(/APP_URL.*\.env\.example/);
  });
});
