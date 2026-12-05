import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MAIL_TEMPLATES } from '@literaclubs/notification';
import { createTransport } from 'nodemailer';
import { SmtpMailSender } from '../../smtp-mail-sender.provider';

const sendMail = jest.fn();
jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({ sendMail })),
}));

const FULL_PARAMS = {
  name: 'Ana',
  link: 'http://x/confirm-email?token=t%2B',
  maskedEmail: 'a***@b.co',
};

function build(env: Record<string, string> = {}): SmtpMailSender {
  const values: Record<string, string> = {
    SMTP_HOST: 'localhost',
    SMTP_PORT: '1025',
    MAIL_FROM: 'LiteraClubs <nao-responda@literaclubs.local>',
    ...env,
  };
  return new SmtpMailSender({
    get: (key: string) => values[key],
  } as unknown as ConfigService);
}

describe('SmtpMailSender', () => {
  beforeEach(() => {
    sendMail.mockReset();
    sendMail.mockResolvedValue({});
    jest.mocked(createTransport).mockClear();
  });

  test('every template has copy', () => {
    const sender = build();
    for (const template of MAIL_TEMPLATES) {
      expect(
        sender.render({ to: 'a@b.co', template, params: FULL_PARAMS }).isOk,
      ).toBe(true);
    }
  });

  test('fills params into text and escapes them in html', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'passwordChangedNotice',
      params: { name: '<Ana & "Bia">' },
    }).instance;
    expect(r.text).toContain('Olá, <Ana & "Bia">.');
    expect(r.html).toContain('Olá, &lt;Ana &amp; &quot;Bia&quot;&gt;.');
  });

  test('renders the action as a link in html and as label: url in text', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'emailChangeConfirmation',
      params: FULL_PARAMS,
    }).instance;
    expect(r.html).toContain('href="http://x/confirm-email?token=t%2B"');
    expect(r.html).toContain('Confirmar e-mail novo');
    expect(r.text).toContain(
      'Confirmar e-mail novo: http://x/confirm-email?token=t%2B',
    );
    expect(r.text).toContain('\n\n');
  });

  test('escapes the href value', () => {
    const r = build().render({
      to: 'a@b.co',
      template: 'emailChangeConfirmation',
      params: { ...FULL_PARAMS, link: 'http://x/?a=1&b="2"' },
    }).instance;
    expect(r.html).toContain('href="http://x/?a=1&amp;b=&quot;2&quot;"');
  });

  test('a missing param fails with MAIL_TEMPLATE_PARAM_MISSING', () => {
    expect(
      build().render({
        to: 'a@b.co',
        template: 'passwordChangedNotice',
        params: {},
      }).errors,
    ).toEqual(['MAIL_TEMPLATE_PARAM_MISSING']);
  });

  test('send passes from, to, subject, text and html to nodemailer', async () => {
    const result = await build().send({
      to: 'a@b.co',
      template: 'passwordChangedNotice',
      params: { name: 'Ana' },
    });
    expect(result.isOk).toBe(true);
    expect(sendMail).toHaveBeenCalledWith({
      from: 'LiteraClubs <nao-responda@literaclubs.local>',
      to: 'a@b.co',
      subject: 'Sua senha do LiteraClubs foi alterada',
      text: expect.stringContaining('Olá, Ana.'),
      html: expect.stringContaining('Olá, Ana.'),
    });
  });

  test('send answers a failure when nodemailer rejects', async () => {
    sendMail.mockRejectedValue(new Error('smtp down'));
    const result = await build().send({
      to: 'a@b.co',
      template: 'passwordChangedNotice',
      params: { name: 'Ana' },
    });
    expect(result.isFailure).toBe(true);
  });

  test('a failed send logs the template and the error, never the recipient address', async () => {
    const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    sendMail.mockRejectedValue(
      Object.assign(new Error('rejected a@b.co'), { code: 'ECONNECTION' }),
    );
    await build().send({
      to: 'a@b.co',
      template: 'passwordChangedNotice',
      params: { name: 'Ana' },
    });
    expect(logged).toHaveBeenCalledTimes(1);
    const output = JSON.stringify(logged.mock.calls);
    expect(output).toContain('passwordChangedNotice');
    expect(output).toContain('ECONNECTION');
    expect(output).not.toContain('a@b.co');
    logged.mockRestore();
  });

  test('send answers a failure without calling nodemailer when a param is missing', async () => {
    const result = await build().send({
      to: 'a@b.co',
      template: 'passwordChangedNotice',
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

  test('construction throws when SMTP_HOST or MAIL_FROM is missing', () => {
    expect(() => build({ SMTP_HOST: '' })).toThrow(/SMTP_HOST.*\.env\.example/);
    expect(() => build({ MAIL_FROM: '' })).toThrow(/MAIL_FROM.*\.env\.example/);
  });
});
