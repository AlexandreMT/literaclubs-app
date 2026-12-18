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

  test('sends account.passwordChangedNotice in pt-BR with America/Sao_Paulo timezone', async () => {
    await listener.onPasswordChanged({
      name: ACCOUNT_PASSWORD_CHANGED_EVENT,
      occurredAt: new Date('2026-12-15T17:32:00Z'),
      payload: {
        userId: 'user-1',
        email: 'ana@exemplo.com',
        name: 'Ana Souza',
        locale: 'pt-BR',
        timeZone: 'America/Sao_Paulo',
      },
    });

    expect(send).toHaveBeenCalledWith({
      to: 'ana@exemplo.com',
      template: ACCOUNT_MAIL_TEMPLATES.PASSWORD_CHANGED_NOTICE,
      locale: 'pt-BR',
      params: {
        name: 'Ana Souza',
        changedAt: '15 de dezembro de 2026 às 14:32 BRT',
      },
    });
    expect(warn).not.toHaveBeenCalled();
  });

  test('sends account.passwordChangedNotice in en defaulting to UTC when timeZone is omitted', async () => {
    await listener.onPasswordChanged({
      name: ACCOUNT_PASSWORD_CHANGED_EVENT,
      occurredAt: new Date('2026-12-15T17:32:00Z'),
      payload: {
        userId: 'user-1',
        email: 'ana@exemplo.com',
        name: 'Ana Souza',
        locale: 'en',
        timeZone: undefined,
      },
    });

    expect(send).toHaveBeenCalledWith({
      to: 'ana@exemplo.com',
      template: ACCOUNT_MAIL_TEMPLATES.PASSWORD_CHANGED_NOTICE,
      locale: 'en',
      params: {
        name: 'Ana Souza',
        changedAt: 'December 15, 2026 at 5:32 PM UTC',
      },
    });
    expect(warn).not.toHaveBeenCalled();
  });

  test('sends account.passwordChangedNotice in es with America/New_York timezone', async () => {
    await listener.onPasswordChanged({
      name: ACCOUNT_PASSWORD_CHANGED_EVENT,
      occurredAt: new Date('2026-12-15T17:32:00Z'),
      payload: {
        userId: 'user-1',
        email: 'ana@exemplo.com',
        name: 'Ana Souza',
        locale: 'es',
        timeZone: 'America/New_York',
      },
    });

    expect(send).toHaveBeenCalledWith({
      to: 'ana@exemplo.com',
      template: ACCOUNT_MAIL_TEMPLATES.PASSWORD_CHANGED_NOTICE,
      locale: 'es',
      params: {
        name: 'Ana Souza',
        changedAt: '15 de diciembre de 2026 a las 12:32 GMT-5',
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
        locale: 'pt-BR',
      },
    });

    expect(warn).toHaveBeenCalledTimes(1);
    const message = String(warn.mock.calls[0][0]);
    expect(message).toContain('user-1');
    expect(message).not.toContain('ana@exemplo.com');
  });

  test('sends account.emailChangeNotice on pending email change with requester locale', async () => {
    await listener.onEmailChangeRequested({
      name: ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
      occurredAt: new Date(),
      payload: {
        kind: 'pending',
        userId: 'user-1',
        currentEmail: 'ana@exemplo.com',
        maskedNewEmail: 'n•••@exemplo.com',
        name: 'Ana Souza',
        locale: 'es',
      },
    });

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      to: 'ana@exemplo.com',
      template: ACCOUNT_MAIL_TEMPLATES.EMAIL_CHANGE_NOTICE,
      locale: 'es',
      params: { name: 'Ana Souza', maskedEmail: 'n•••@exemplo.com' },
    });
    expect(warn).not.toHaveBeenCalled();
  });

  test('sends account.emailInUseNotice with targetLocale and account.emailChangeNotice with locale on in_use email change', async () => {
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
        locale: 'en',
        targetLocale: 'pt-BR',
      },
    });

    expect(send.mock.calls).toEqual([
      [
        {
          to: 'bia@exemplo.com',
          template: ACCOUNT_MAIL_TEMPLATES.EMAIL_IN_USE_NOTICE,
          locale: 'pt-BR',
          params: {},
        },
      ],
      [
        {
          to: 'ana@exemplo.com',
          template: ACCOUNT_MAIL_TEMPLATES.EMAIL_CHANGE_NOTICE,
          locale: 'en',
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
        locale: 'pt-BR',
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
        locale: 'pt-BR',
        targetLocale: 'en',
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
