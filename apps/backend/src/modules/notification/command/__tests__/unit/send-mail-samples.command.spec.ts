import { INestApplicationContext } from '@nestjs/common';
import { Result } from '@literaclubs/shared';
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
  it('queues every sample in order for the given address', async () => {
    const send = jest.fn().mockResolvedValue(Result.ok());

    const result = await sendMailSamples(appWith(send), 'x@y.co');

    expect(result.isFailure).toBe(false);
    expect(result.instance).toEqual({ queued: 2 });
    expect(send.mock.calls).toEqual([
      [{ to: 'x@y.co', template: 'first', params: { name: 'Ana' } }],
      [
        {
          to: 'x@y.co',
          template: 'second',
          params: { link: 'https://x.test' },
        },
      ],
    ]);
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
