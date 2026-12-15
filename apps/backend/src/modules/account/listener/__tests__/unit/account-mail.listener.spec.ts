import { Logger } from '@nestjs/common';
import {
  ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
  ACCOUNT_MAIL_TEMPLATES,
  ACCOUNT_PASSWORD_CHANGED_EVENT,
} from '@literaclubs/account';
import { Result } from '@literaclubs/shared';
import type { QueuedMailSender } from '../../../../notification';
import { AccountMailListener } from '../../account-mail.listener';

describe('AccountMailListener', () => {
  let send: jest.Mock;
  let warn: jest.SpyInstance;
  let listener: AccountMailListener;

  beforeEach(() => {
    send = jest.fn().mockResolvedValue(Result.ok());
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    listener = new AccountMailListener({ send } as unknown as QueuedMailSender);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('sends account.passwordChangedNotice on account.password_changed', async () => {
    await listener.onPasswordChanged({
      name: ACCOUNT_PASSWORD_CHANGED_EVENT,
      occurredAt: new Date('2026-12-15T17:32:00Z'),
      payload: {
        userId: 'user-1',
        email: 'ana@exemplo.com',
        name: 'Ana Souza',
      },
    });

    expect(send).toHaveBeenCalledWith({
      to: 'ana@exemplo.com',
      template: ACCOUNT_MAIL_TEMPLATES.PASSWORD_CHANGED_NOTICE,
      params: {
        name: 'Ana Souza',
        changedAt: '15 de dezembro de 2026 às 14:32',
      },
    });
    expect(warn).not.toHaveBeenCalled();
  });

  test('warns without leaking e-mail when passwordChangedNotice fails', async () => {
    send.mockResolvedValue(Result.fail('SMTP_DOWN'));

    await listener.onPasswordChanged({
      name: ACCOUNT_PASSWORD_CHANGED_EVENT,
      occurredAt: new Date(),
      payload: {
        userId: 'user-1',
        email: 'ana@exemplo.com',
        name: 'Ana Souza',
      },
    });

    expect(warn).toHaveBeenCalledTimes(1);
    const message = String(warn.mock.calls[0][0]);
    expect(message).toContain('user-1');
    expect(message).not.toContain('ana@exemplo.com');
  });

  test('sends account.emailChangeNotice on pending email change', async () => {
    await listener.onEmailChangeRequested({
      name: ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
      occurredAt: new Date(),
      payload: {
        kind: 'pending',
        userId: 'user-1',
        currentEmail: 'ana@exemplo.com',
        maskedNewEmail: 'n•••@exemplo.com',
        name: 'Ana Souza',
      },
    });

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      to: 'ana@exemplo.com',
      template: ACCOUNT_MAIL_TEMPLATES.EMAIL_CHANGE_NOTICE,
      params: { name: 'Ana Souza', maskedEmail: 'n•••@exemplo.com' },
    });
    expect(warn).not.toHaveBeenCalled();
  });

  test('sends account.emailInUseNotice and account.emailChangeNotice on in_use email change', async () => {
    await listener.onEmailChangeRequested({
      name: ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
      occurredAt: new Date(),
      payload: {
        kind: 'in_use',
        userId: 'user-1',
        currentEmail: 'ana@exemplo.com',
        targetEmail: 'bia@exemplo.com',
        maskedNewEmail: 'b•••@exemplo.com',
        name: 'Ana Souza',
      },
    });

    expect(send.mock.calls).toEqual([
      [
        {
          to: 'bia@exemplo.com',
          template: ACCOUNT_MAIL_TEMPLATES.EMAIL_IN_USE_NOTICE,
          params: {},
        },
      ],
      [
        {
          to: 'ana@exemplo.com',
          template: ACCOUNT_MAIL_TEMPLATES.EMAIL_CHANGE_NOTICE,
          params: { name: 'Ana Souza', maskedEmail: 'b•••@exemplo.com' },
        },
      ],
    ]);
    expect(warn).not.toHaveBeenCalled();
  });

  test('logs identical privacy-safe warning regardless of pending vs in_use failure', async () => {
    send.mockResolvedValue(Result.fail('SMTP_DOWN'));

    await listener.onEmailChangeRequested({
      name: ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
      occurredAt: new Date(),
      payload: {
        kind: 'pending',
        userId: 'user-1',
        currentEmail: 'ana@exemplo.com',
        maskedNewEmail: 'n•••@exemplo.com',
        name: 'Ana Souza',
      },
    });
    const pendingMessage = String(warn.mock.calls[0][0]);

    warn.mockClear();
    await listener.onEmailChangeRequested({
      name: ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
      occurredAt: new Date(),
      payload: {
        kind: 'in_use',
        userId: 'user-1',
        currentEmail: 'ana@exemplo.com',
        targetEmail: 'bia@exemplo.com',
        maskedNewEmail: 'b•••@exemplo.com',
        name: 'Ana Souza',
      },
    });
    const inUseMessage = String(warn.mock.calls[0][0]);

    expect(pendingMessage).toBe(inUseMessage);
    expect(pendingMessage).toContain('user-1');
    expect(pendingMessage).not.toContain('exemplo.com');
    expect(pendingMessage).not.toContain('pending');
    expect(pendingMessage).not.toContain('in_use');
  });
});
