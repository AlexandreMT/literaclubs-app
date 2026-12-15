import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import {
  MailTemplateRegistry,
  type MailTemplateCopy,
} from '../../mail-template-registry.provider';
import { SmtpMailSender } from '../../smtp-mail-sender.provider';

const sendMail = jest.fn();
jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({ sendMail })),
}));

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
};

function build(env: Record<string, string> = {}): SmtpMailSender {
  const values: Record<string, string> = {
    SMTP_HOST: 'localhost',
    SMTP_PORT: '1025',
    MAIL_FROM: 'LiteraClubs <nao-responda@literaclubs.local>',
    APP_URL: 'https://app.test/',
    ...env,
  };
  const registry = new MailTemplateRegistry();
  registry.register(TEST_TEMPLATES);
  return new SmtpMailSender(
    { get: (key: string) => values[key] } as unknown as ConfigService,
    registry,
  );
}

describe('SmtpMailSender', () => {
  beforeEach(() => {
    sendMail.mockReset();
    sendMail.mockResolvedValue({});
    jest.mocked(createTransport).mockClear();
  });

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
    expect(r.html.match(/href="http:\/\/x\/confirm\?token=abc"/g)).toHaveLength(
      2,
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

  test('send passes from, to, subject, text and html to nodemailer', async () => {
    const result = await build().send({
      to: 'a@b.co',
      template: 'test.notice',
      params: { name: 'Ana' },
    });
    expect(result.isOk).toBe(true);
    expect(sendMail).toHaveBeenCalledWith({
      from: 'LiteraClubs <nao-responda@literaclubs.local>',
      to: 'a@b.co',
      subject: 'Aviso para Ana',
      text: expect.stringContaining('Olá, Ana.'),
      html: expect.stringContaining('Olá, Ana.'),
    });
  });

  test('send answers a failure when nodemailer rejects', async () => {
    sendMail.mockRejectedValue(new Error('smtp down'));
    const result = await build().send({
      to: 'a@b.co',
      template: 'test.notice',
      params: { name: 'Ana' },
    });
    expect(result.isFailure).toBe(true);
    expect(result.errors).toEqual(['MAIL_SEND_FAILED']);
  });

  test('a failed send logs a fixed message and the error, never the template or the recipient address', async () => {
    const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    sendMail.mockRejectedValue(
      Object.assign(new Error('rejected a@b.co'), { code: 'ECONNECTION' }),
    );
    await build().send({
      to: 'a@b.co',
      template: 'test.notice',
      params: { name: 'Ana' },
    });
    expect(logged).toHaveBeenCalledTimes(1);
    const output = JSON.stringify(logged.mock.calls);
    expect(output).toContain('Could not send mail');
    expect(output).not.toContain('test.notice');
    expect(output).toContain('ECONNECTION');
    expect(output).not.toContain('a@b.co');
    logged.mockRestore();
  });

  test('send answers a failure without calling nodemailer when a param is missing', async () => {
    const result = await build().send({
      to: 'a@b.co',
      template: 'test.notice',
      params: {},
    });
    expect(result.errors).toEqual(['MAIL_TEMPLATE_PARAM_MISSING']);
    expect(sendMail).not.toHaveBeenCalled();
  });

  test('without SMTP_USER/SMTP_PASS the transport has no auth', () => {
    build();
    expect(createTransport).toHaveBeenCalledWith({
      host: 'localhost',
      port: 1025,
      secure: false,
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000,
    });
  });

  test('with SMTP_USER and SMTP_PASS the transport authenticates', () => {
    build({ SMTP_USER: 'u', SMTP_PASS: 'p', SMTP_SECURE: 'true' });
    expect(createTransport).toHaveBeenCalledWith({
      host: 'localhost',
      port: 1025,
      secure: true,
      auth: { user: 'u', pass: 'p' },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 10000,
    });
  });

  test('construction throws when SMTP_HOST, MAIL_FROM or APP_URL is missing', () => {
    expect(() => build({ SMTP_HOST: '' })).toThrow(/SMTP_HOST.*\.env\.example/);
    expect(() => build({ MAIL_FROM: '' })).toThrow(/MAIL_FROM.*\.env\.example/);
    expect(() => build({ APP_URL: '' })).toThrow(/APP_URL.*\.env\.example/);
  });
});
