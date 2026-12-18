import { ConfigService } from '@nestjs/config';
import type { MailMessage } from '@literaclubs/notification';
import {
  type LocalizedMailTemplates,
  MailTemplateRegistry,
  type MailTemplateCopy,
} from '../../mail-template-registry.provider';
import { MailRenderer } from '../../mail-renderer.provider';

const PT_TEMPLATES: Record<string, MailTemplateCopy> = {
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

const EN_TEMPLATES: Record<string, MailTemplateCopy> = {
  'test.notice': {
    subject: 'Notice for {name}',
    preheader: 'Something happened, {name}',
    overline: 'Your account',
    title: 'A notice',
    paragraphs: ['Hi, {name}.', 'Something happened on your account.'],
    footer: 'You received this e-mail because you have an account.',
  },
  'test.action': {
    subject: 'Confirm your action',
    preheader: 'The link is valid for 24 hours.',
    overline: 'Your account',
    title: 'Confirm your action',
    paragraphs: ['Hi, {name}.', 'Use the button below to continue.'],
    action: { label: 'Confirm action', url: '{link}' },
    footer: 'You received this e-mail because you asked.',
  },
  'test.security': {
    subject: 'Security notice',
    preheader: 'Check this',
    overline: 'Security',
    tone: 'security',
    title: 'Your password was changed',
    paragraphs: ['Was this you?'],
    alert: "Wasn't you? Change your password.",
    action: { label: 'Change my password', url: '{appUrl}/profile' },
    secondary: {
      text: 'Need help?',
      label: 'Sign in',
      url: '{appUrl}/sign-in',
    },
    after: "If this wasn't you, ignore.",
    footer: 'You received this e-mail because it is your account address.',
  },
  'test.cover': {
    subject: 'Invite',
    preheader: 'Invite',
    overline: 'Club',
    title: 'Invite',
    paragraphs: ['Hi.'],
    cover: { url: '{coverUrl}', alt: 'Cover of {clubName}' },
    footer: 'Footer.',
  },
};

const ES_TEMPLATES: Record<string, MailTemplateCopy> = {
  'test.notice': {
    subject: 'Aviso para {name}',
    preheader: 'Algo pasó, {name}',
    overline: 'Tu cuenta',
    title: 'Un aviso',
    paragraphs: ['Hola, {name}.', 'Algo pasó en tu cuenta.'],
    footer: 'Recibiste este correo porque tienes una cuenta.',
  },
  'test.action': {
    subject: 'Confirma tu acción',
    preheader: 'El enlace es válido por 24 horas.',
    overline: 'Tu cuenta',
    title: 'Confirma tu acción',
    paragraphs: ['Hola, {name}.', 'Usa el botón de abajo para continuar.'],
    action: { label: 'Confirmar acción', url: '{link}' },
    footer: 'Recibiste este correo porque lo pediste.',
  },
  'test.security': {
    subject: 'Aviso de seguridad',
    preheader: 'Revisa esto',
    overline: 'Seguridad',
    tone: 'security',
    title: 'Tu contraseña fue cambiada',
    paragraphs: ['¿Fuiste tú?'],
    alert: '¿No fuiste tú? Cambia tu contraseña.',
    action: { label: 'Cambiar mi contraseña', url: '{appUrl}/profile' },
    secondary: {
      text: '¿Necesitas ayuda?',
      label: 'Entrar',
      url: '{appUrl}/sign-in',
    },
    after: 'Si no fuiste tú, ignora.',
    footer: 'Recibiste este correo porque es la dirección de tu cuenta.',
  },
  'test.cover': {
    subject: 'Invitación',
    preheader: 'Invitación',
    overline: 'Club',
    title: 'Invitación',
    paragraphs: ['Hola.'],
    cover: { url: '{coverUrl}', alt: 'Portada de {clubName}' },
    footer: 'Pie.',
  },
};

const TEST_TEMPLATES: LocalizedMailTemplates = {
  'pt-BR': PT_TEMPLATES,
  en: EN_TEMPLATES,
  es: ES_TEMPLATES,
};

function build(env: Record<string, string> = {}): MailRenderer {
  const values: Record<string, string> = {
    APP_URL: 'https://app.test/',
    ...env,
  };
  const registry = new MailTemplateRegistry();
  registry.register(
    TEST_TEMPLATES,
    Object.fromEntries(Object.keys(PT_TEMPLATES).map((key) => [key, {}])),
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
      locale: 'pt-BR',
      params: {},
    });
    expect(result.errors).toEqual(['MAIL_TEMPLATE_NOT_FOUND']);
  });

  test('renders each locale with its own <html lang> and layout copy', () => {
    const renderer = build({ SUPPORT_URL: 'https://app.test/help' });

    const pt = renderer.render({
      to: 'a@b.co',
      template: 'test.action',
      locale: 'pt-BR',
      params: { name: 'Ana', link: 'https://app.test/go' },
    }).instance;
    expect(pt.subject).toBe('Confirme sua ação');
    expect(pt.html).toContain('<html lang="pt-BR"');
    expect(pt.html).toContain('Se o botão não funcionar');
    expect(pt.html).toContain('não responda');
    expect(pt.html).toContain('Fale com o suporte');
    expect(pt.html).toContain('Leitura em companhia');

    const en = renderer.render({
      to: 'a@b.co',
      template: 'test.action',
      locale: 'en',
      params: { name: 'Ana', link: 'https://app.test/go' },
    }).instance;
    expect(en.subject).toBe('Confirm your action');
    expect(en.html).toContain('<html lang="en"');
    expect(en.html).toContain('If the button does not work');
    expect(en.html).toContain('please do not reply');
    expect(en.html).toContain('Contact support');
    expect(en.html).toContain('Reading in good company');

    const es = renderer.render({
      to: 'a@b.co',
      template: 'test.action',
      locale: 'es',
      params: { name: 'Ana', link: 'https://app.test/go' },
    }).instance;
    expect(es.subject).toBe('Confirma tu acción');
    expect(es.html).toContain('<html lang="es"');
    expect(es.html).toContain('Si el botón no funciona');
    expect(es.html).toContain('no respondas');
    expect(es.html).toContain('Habla con soporte');
    expect(es.html).toContain('Lectura en compañía');
  });

  test('renders legacy jobs missing locale in default en locale without error', () => {
    const legacyMessage = {
      to: 'a@b.co',
      template: 'test.notice',
      params: { name: 'Ana' },
    } as MailMessage;

    const result = build().render(legacyMessage);

    expect(result.isOk).toBe(true);
    expect(result.instance.subject).toBe('Notice for Ana');
    expect(result.instance.html).toContain('<html lang="en"');
    expect(result.instance.text).toContain('Hi, Ana.');
  });

  test('fills params into text and escapes them in html', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'test.notice',
      locale: 'pt-BR',
      params: { name: '<Ana & "Bia">' },
    }).instance;
    expect(r.text).toContain('Olá, <Ana & "Bia">.');
    expect(r.html).toContain('Olá, &lt;Ana &amp; &quot;Bia&quot;&gt;.');
  });

  test('renders the action as a link in html and as label: url in text', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'test.action',
      locale: 'pt-BR',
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
      locale: 'pt-BR',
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
      locale: 'pt-BR',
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
      locale: 'pt-BR',
      params: {},
    }).instance;
    expect(r.html).toContain('href="https://app.test/profile"');
    expect(r.text).toContain('https://app.test/profile');
  });

  test('the footer links to support only when SUPPORT_URL is set', () => {
    const message: MailMessage = {
      to: 'a@b.co',
      template: 'test.notice',
      locale: 'pt-BR',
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
      locale: 'pt-BR',
      params: { name: 'Ana' },
    }).instance;
    expect(r.html).toContain('<span style="white-space:nowrap">e-mail</span>');
  });

  test('escapes the href value', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'test.action',
      locale: 'pt-BR',
      params: { name: 'Ana', link: 'http://x/?a=1&b="2"' },
    }).instance;
    expect(r.html).toContain('href="http://x/?a=1&amp;b=&quot;2&quot;"');
  });

  test('a missing param fails with MAIL_TEMPLATE_PARAM_MISSING', () => {
    expect(
      build().render({
        to: 'a@b.co',
        template: 'test.notice',
        locale: 'pt-BR',
        params: {},
      }).errors,
    ).toEqual(['MAIL_TEMPLATE_PARAM_MISSING']);
  });

  test('renders param values literally: escaped in HTML, never filled twice', () => {
    const result = build().render({
      to: 'a@b.co',
      template: 'test.notice',
      locale: 'pt-BR',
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
      locale: 'pt-BR',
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
        locale: 'pt-BR',
        params: { clubName: 'Leituras' },
      }).errors,
    ).toEqual(['MAIL_TEMPLATE_PARAM_MISSING']);
  });

  test('construction throws when APP_URL is missing', () => {
    expect(() => build({ APP_URL: '' })).toThrow(/APP_URL.*\.env\.example/);
  });
});
