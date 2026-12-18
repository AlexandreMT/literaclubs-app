import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { MailMessage } from '@literaclubs/notification';
import { MailRenderer } from '../../../provider/mail-renderer.provider';
import { MailTemplateRegistry } from '../../../provider/mail-template-registry.provider';
import { MAIL_SEND_QUEUE } from '../../../provider/queued-mail-sender.provider';
import { SmtpMailTransport } from '../../../provider/smtp-mail-transport.provider';
import { FakeJobQueue } from '../../../provider/__tests__/mock/fake-job-queue.provider';
import { MailDeliveryWorker } from '../../mail-delivery.worker';

const MESSAGE: MailMessage = {
  to: 'a@b.co',
  template: 'test.notice',
  locale: 'pt-BR',
  params: { name: 'Ana' },
};

describe('MailDeliveryWorker', () => {
  let queue: FakeJobQueue;
  let deliver: jest.Mock;
  let registry: MailTemplateRegistry;
  let worker: MailDeliveryWorker;
  let logged: jest.SpyInstance;

  beforeEach(() => {
    registry = new MailTemplateRegistry();
    registry.register(
      {
        'pt-BR': {
          'test.notice': {
            subject: 'Aviso para {name}',
            preheader: 'Algo aconteceu',
            overline: 'Sua conta',
            title: 'Um aviso',
            paragraphs: ['Olá, {name}.'],
            footer: 'Rodapé',
          },
        },
        en: {
          'test.notice': {
            subject: 'Notice for {name}',
            preheader: 'Something happened',
            overline: 'Your account',
            title: 'A notice',
            paragraphs: ['Hi, {name}.'],
            footer: 'Footer',
          },
        },
        es: {
          'test.notice': {
            subject: 'Aviso para {name}',
            preheader: 'Algo pasó',
            overline: 'Tu cuenta',
            title: 'Un aviso',
            paragraphs: ['Hola, {name}.'],
            footer: 'Pie',
          },
        },
      },
      { 'test.notice': { name: 'Ana' } },
    );
    const renderer = new MailRenderer(
      new ConfigService({ APP_URL: 'http://localhost:3000' }),
      registry,
    );
    deliver = jest.fn().mockResolvedValue(undefined);
    queue = new FakeJobQueue();
    worker = new MailDeliveryWorker(
      renderer,
      { deliver } as unknown as SmtpMailTransport,
      queue,
    );
    logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  afterEach(() => logged.mockRestore());

  test('boot registers a handler on the mail queue', async () => {
    await worker.onApplicationBootstrap();
    expect(queue.handlers.has(MAIL_SEND_QUEUE)).toBe(true);
  });

  test('boot rejects when the queue cannot register the worker', async () => {
    queue.failing = true;
    await expect(worker.onApplicationBootstrap()).rejects.toThrow();
  });

  test('delivers the rendered mail once in the message locale', async () => {
    await worker.deliver({ id: 'j1', payload: MESSAGE });
    expect(deliver).toHaveBeenCalledTimes(1);
    const [to, rendered] = deliver.mock.calls[0] as [
      string,
      { subject: string; html: string },
    ];
    expect(to).toBe('a@b.co');
    expect(rendered.subject).toBe('Aviso para Ana');
    expect(rendered.html).toContain('<html lang="pt-BR"');
  });

  test('delivers a legacy queued payload without locale in default en locale', async () => {
    const legacyPayload = {
      to: 'a@b.co',
      template: 'test.notice',
      params: { name: 'Ana' },
    } as MailMessage;

    await worker.deliver({ id: 'j-legacy', payload: legacyPayload });

    expect(deliver).toHaveBeenCalledTimes(1);
    const [to, rendered] = deliver.mock.calls[0] as [
      string,
      { subject: string; html: string },
    ];
    expect(to).toBe('a@b.co');
    expect(rendered.subject).toBe('Notice for Ana');
    expect(rendered.html).toContain('<html lang="en"');
  });

  test('rethrows the transport error unchanged and logs nothing itself', async () => {
    const failure = new Error('rejected a@b.co');
    deliver.mockRejectedValue(failure);
    await expect(worker.deliver({ id: 'j1', payload: MESSAGE })).rejects.toBe(
      failure,
    );
    expect(logged).not.toHaveBeenCalled();
  });

  test('a template that no longer exists is dropped with one log and no delivery', async () => {
    await worker.deliver({
      id: 'j2',
      payload: { ...MESSAGE, template: 'test.gone' },
    });
    expect(deliver).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledWith(
      'Mail job j2 dropped: MAIL_TEMPLATE_NOT_FOUND',
    );
    const output = JSON.stringify(logged.mock.calls);
    expect(output).not.toContain('a@b.co');
    expect(output).not.toContain('test.gone');
  });

  test('a missing param is dropped with one log and no delivery', async () => {
    await worker.deliver({ id: 'j3', payload: { ...MESSAGE, params: {} } });
    expect(deliver).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledWith(
      'Mail job j3 dropped: MAIL_TEMPLATE_PARAM_MISSING',
    );
    expect(logged).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logged.mock.calls)).not.toContain('a@b.co');
  });
});
