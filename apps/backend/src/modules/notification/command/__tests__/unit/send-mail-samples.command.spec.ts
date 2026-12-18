import { INestApplicationContext } from '@nestjs/common';
import { AppLocaleErrors, Result } from '@literaclubs/shared';
import { QueuedMailSender } from '../../../provider/queued-mail-sender.provider';
import { sendMailSamples } from '../../send-mail-samples.command';

const SAMPLES = [
  { template: 'first', params: { name: 'Ana' } },
  { template: 'second', params: { link: 'https://x.test' } },
];

function appWith(send: jest.Mock): INestApplicationContext {
  const registry = { samples: () => SAMPLES };
  return {
    get: (token: unknown) => (token === QueuedMailSender ? { send } : registry),
  } as unknown as INestApplicationContext;
}

describe('sendMailSamples', () => {
  it('queues every sample across all APP_LOCALES when locale is omitted', async () => {
    const send = jest.fn().mockResolvedValue(Result.ok());

    const result = await sendMailSamples(appWith(send), 'x@y.co');

    expect(result.isFailure).toBe(false);
    expect(result.instance).toEqual({ queued: 6 });
    expect(send.mock.calls).toEqual([
      [
        {
          to: 'x@y.co',
          template: 'first',
          locale: 'pt-BR',
          params: { name: 'Ana' },
        },
      ],
      [
        {
          to: 'x@y.co',
          template: 'second',
          locale: 'pt-BR',
          params: { link: 'https://x.test' },
        },
      ],
      [
        {
          to: 'x@y.co',
          template: 'first',
          locale: 'en',
          params: { name: 'Ana' },
        },
      ],
      [
        {
          to: 'x@y.co',
          template: 'second',
          locale: 'en',
          params: { link: 'https://x.test' },
        },
      ],
      [
        {
          to: 'x@y.co',
          template: 'first',
          locale: 'es',
          params: { name: 'Ana' },
        },
      ],
      [
        {
          to: 'x@y.co',
          template: 'second',
          locale: 'es',
          params: { link: 'https://x.test' },
        },
      ],
    ]);
  });

  it('queues only the requested locale when locale is provided', async () => {
    const send = jest.fn().mockResolvedValue(Result.ok());

    const result = await sendMailSamples(appWith(send), 'x@y.co', 'es');

    expect(result.isFailure).toBe(false);
    expect(result.instance).toEqual({ queued: 2 });
    expect(send.mock.calls).toEqual([
      [
        {
          to: 'x@y.co',
          template: 'first',
          locale: 'es',
          params: { name: 'Ana' },
        },
      ],
      [
        {
          to: 'x@y.co',
          template: 'second',
          locale: 'es',
          params: { link: 'https://x.test' },
        },
      ],
    ]);
  });

  it('fails with INVALID_APP_LOCALE without queuing when locale is unsupported', async () => {
    const send = jest.fn().mockResolvedValue(Result.ok());

    const result = await sendMailSamples(appWith(send), 'x@y.co', 'fr');

    expect(result.isFailure).toBe(true);
    expect(result.errors).toEqual([AppLocaleErrors.INVALID_APP_LOCALE]);
    expect(send).not.toHaveBeenCalled();
  });

  it('fails with the sender error code and nothing else', async () => {
    const send = jest
      .fn()
      .mockResolvedValueOnce(Result.ok())
      .mockResolvedValueOnce(Result.fail('MAIL_TEMPLATE_PARAM_MISSING'));

    const result = await sendMailSamples(appWith(send), 'x@y.co');

    expect(result.isFailure).toBe(true);
    expect(result.errors).toEqual(['MAIL_TEMPLATE_PARAM_MISSING']);
  });
});
