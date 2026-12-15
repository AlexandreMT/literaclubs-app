import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport } from 'nodemailer';
import { SmtpMailTransport } from '../../smtp-mail-transport.provider';

const sendMail = jest.fn();
jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({ sendMail })),
}));

const RENDERED = {
  subject: 'Aviso para Ana',
  text: 'Olá, Ana.',
  html: '<p>Olá, Ana.</p>',
};

function build(env: Record<string, string> = {}): SmtpMailTransport {
  const values: Record<string, string> = {
    SMTP_HOST: 'localhost',
    SMTP_PORT: '1025',
    MAIL_FROM: 'LiteraClubs <nao-responda@literaclubs.local>',
    ...env,
  };
  return new SmtpMailTransport({
    get: (key: string) => values[key],
  } as unknown as ConfigService);
}

describe('SmtpMailTransport', () => {
  beforeEach(() => {
    sendMail.mockReset();
    sendMail.mockResolvedValue({});
    jest.mocked(createTransport).mockClear();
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

  test('deliver passes from, to, subject, text and html to nodemailer', async () => {
    await build().deliver('a@b.co', RENDERED);
    expect(sendMail).toHaveBeenCalledWith({
      from: 'LiteraClubs <nao-responda@literaclubs.local>',
      to: 'a@b.co',
      subject: 'Aviso para Ana',
      text: 'Olá, Ana.',
      html: '<p>Olá, Ana.</p>',
    });
  });

  test('deliver rejects with the transport error unchanged and logs nothing', async () => {
    const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const failure = new Error('smtp down');
    sendMail.mockRejectedValue(failure);
    await expect(build().deliver('a@b.co', RENDERED)).rejects.toBe(failure);
    expect(logged).not.toHaveBeenCalled();
    logged.mockRestore();
  });
});
