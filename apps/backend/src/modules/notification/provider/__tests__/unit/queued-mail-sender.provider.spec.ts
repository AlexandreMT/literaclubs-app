import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MailRenderer } from '../../mail-renderer.provider';
import { MailTemplateRegistry } from '../../mail-template-registry.provider';
import {
  MAIL_SEND_JOB_OPTIONS,
  MAIL_SEND_QUEUE,
  QueuedMailSender,
} from '../../queued-mail-sender.provider';
import { FakeJobQueue } from '../mock/fake-job-queue.provider';

const NOTICE_ENTRY = {
  'test.notice': {
    subject: 'Aviso para {name}',
    preheader: 'Algo aconteceu',
    overline: 'Sua conta',
    title: 'Um aviso',
    paragraphs: ['Olá, {name}.'],
    footer: 'Rodapé',
  },
};

describe('QueuedMailSender', () => {
  let queue: FakeJobQueue;
  let sender: QueuedMailSender;

  beforeEach(() => {
    const registry = new MailTemplateRegistry();
    registry.register(
      {
        'pt-BR': NOTICE_ENTRY,
        en: NOTICE_ENTRY,
        es: NOTICE_ENTRY,
      },
      { 'test.notice': { name: 'Ana' } },
    );
    const config = new ConfigService({ APP_URL: 'http://localhost:3000' });
    queue = new FakeJobQueue();
    sender = new QueuedMailSender(new MailRenderer(config, registry), queue);
  });

  test('an unknown template is refused without queuing', async () => {
    const result = await sender.send({
      to: 'a@b.co',
      template: 'test.unknown',
      locale: 'pt-BR',
      params: {},
    });
    expect(result.errors).toEqual(['MAIL_TEMPLATE_NOT_FOUND']);
    expect(queue.enqueued).toEqual([]);
  });

  test('a missing param is refused without queuing', async () => {
    const result = await sender.send({
      to: 'a@b.co',
      template: 'test.notice',
      locale: 'pt-BR',
      params: {},
    });
    expect(result.errors).toEqual(['MAIL_TEMPLATE_PARAM_MISSING']);
    expect(queue.enqueued).toEqual([]);
  });

  test('a valid message is queued with locale and the retry policy', async () => {
    const result = await sender.send({
      to: 'a@b.co',
      template: 'test.notice',
      locale: 'es',
      params: { name: 'Ana' },
    });
    expect(result.isOk).toBe(true);
    expect(queue.enqueued).toEqual([
      {
        queue: MAIL_SEND_QUEUE,
        payload: {
          to: 'a@b.co',
          template: 'test.notice',
          locale: 'es',
          params: { name: 'Ana' },
        },
        options: MAIL_SEND_JOB_OPTIONS,
      },
    ]);
    expect(MAIL_SEND_QUEUE).toBe('mail.send');
    expect(MAIL_SEND_JOB_OPTIONS).toEqual({
      attempts: 6,
      retryDelaySeconds: 30,
      retryBackoff: true,
      expiresInSeconds: 86400,
    });
  });

  test('an unavailable queue answers MAIL_SEND_FAILED, logs once without personal data and never throws', async () => {
    const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    queue.failing = true;
    const result = await sender.send({
      to: 'a@b.co',
      template: 'test.notice',
      locale: 'pt-BR',
      params: { name: 'Ana' },
    });
    expect(result.errors).toEqual(['MAIL_SEND_FAILED']);
    expect(logged).toHaveBeenCalledTimes(1);
    const output = JSON.stringify(logged.mock.calls);
    expect(output).toContain('JOB_QUEUE_UNAVAILABLE');
    expect(output).not.toContain('a@b.co');
    expect(output).not.toContain('test.notice');
    logged.mockRestore();
  });
});
