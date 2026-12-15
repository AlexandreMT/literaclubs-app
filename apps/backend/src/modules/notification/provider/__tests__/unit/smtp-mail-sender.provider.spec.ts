import { Logger } from '@nestjs/common';
import { Result } from '@literaclubs/shared';
import { MailRenderer, type RenderedMail } from '../../mail-renderer.provider';
import { SmtpMailSender } from '../../smtp-mail-sender.provider';
import { SmtpMailTransport } from '../../smtp-mail-transport.provider';

const MESSAGE = {
  to: 'a@b.co',
  template: 'test.notice',
  params: { name: 'Ana' },
};
const RENDERED: RenderedMail = { subject: 's', text: 't', html: 'h' };

describe('SmtpMailSender', () => {
  const render = jest.fn();
  const deliver = jest.fn();
  const sender = new SmtpMailSender(
    { render } as unknown as MailRenderer,
    { deliver } as unknown as SmtpMailTransport,
  );

  beforeEach(() => {
    render.mockReset();
    deliver.mockReset();
    render.mockReturnValue(Result.ok(RENDERED));
    deliver.mockResolvedValue(undefined);
  });

  test('a valid message is rendered then delivered', async () => {
    const result = await sender.send(MESSAGE);
    expect(result.isOk).toBe(true);
    expect(render).toHaveBeenCalledWith(MESSAGE);
    expect(deliver).toHaveBeenCalledWith('a@b.co', RENDERED);
  });

  test('a render failure is answered without delivering', async () => {
    render.mockReturnValue(Result.fail('MAIL_TEMPLATE_PARAM_MISSING'));
    const result = await sender.send(MESSAGE);
    expect(result.errors).toEqual(['MAIL_TEMPLATE_PARAM_MISSING']);
    expect(deliver).not.toHaveBeenCalled();
  });

  test('a delivery error answers MAIL_SEND_FAILED with a fixed log, never the template or the recipient', async () => {
    const logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    deliver.mockRejectedValue(
      Object.assign(new Error('rejected a@b.co'), { code: 'ECONNECTION' }),
    );
    const result = await sender.send(MESSAGE);
    expect(result.errors).toEqual(['MAIL_SEND_FAILED']);
    expect(logged).toHaveBeenCalledTimes(1);
    const output = JSON.stringify(logged.mock.calls);
    expect(output).toContain('Could not send mail');
    expect(output).toContain('ECONNECTION');
    expect(output).not.toContain('test.notice');
    expect(output).not.toContain('a@b.co');
    logged.mockRestore();
  });
});
