import { ConfigService } from '@nestjs/config';
import { MODULE_METADATA } from '@nestjs/common/constants';
import {
  ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
  ACCOUNT_MAIL_TEMPLATES,
  ACCOUNT_PASSWORD_CHANGED_EVENT,
} from '@literaclubs/account';
import { APP_LOCALES, Result } from '@literaclubs/shared';
import { InProcessEventBus } from '../../../../shared/events';
import {
  MailRenderer,
  MailTemplateRegistry,
  QueuedMailSender,
} from '../../../notification';
import { AccountModule } from '../../account.module';
import { AccountMailListener } from '../../listener/account-mail.listener';
import { AccountDirectoryPrisma } from '../../provider/account-directory.prisma';

const FULL_PARAMS = {
  name: 'Ana Souza',
  link: 'http://localhost:3000/confirm-email?token=abc',
  maskedEmail: 'a•••@exemplo.com',
  changedAt: '15 de dezembro de 2026 às 14:32 BRT',
  expiresInMinutes: '60',
};

describe('AccountModule', () => {
  test('exports only AccountDirectoryPrisma as its NestJS public API', () => {
    const exportsList = Reflect.getMetadata(
      MODULE_METADATA.EXPORTS,
      AccountModule,
    ) as unknown[];
    expect(exportsList).toEqual([AccountDirectoryPrisma]);
  });

  test('onModuleInit registers all account mail templates across APP_LOCALES and subscribes mail event listeners', async () => {
    const registry = new MailTemplateRegistry();
    const eventBus = new InProcessEventBus();
    const send = jest.fn().mockResolvedValue(Result.ok());
    const listener = new AccountMailListener({
      send,
    } as unknown as QueuedMailSender);

    const accountModule = new AccountModule(registry, eventBus, listener);
    accountModule.onModuleInit();

    const renderer = new MailRenderer(
      {
        get: (key: string) =>
          ({
            APP_URL: 'http://localhost:3000',
          })[key],
      } as unknown as ConfigService,
      registry,
    );

    for (const locale of APP_LOCALES) {
      for (const template of Object.values(ACCOUNT_MAIL_TEMPLATES)) {
        const rendered = renderer.render({
          to: 'a@b.co',
          template,
          locale,
          params: FULL_PARAMS,
        });
        expect(rendered.isOk).toBe(true);
        expect(rendered.instance.html).toContain(`<html lang="${locale}"`);
      }
    }

    await eventBus.publish({
      name: ACCOUNT_PASSWORD_CHANGED_EVENT,
      occurredAt: new Date(),
      payload: {
        userId: 'u-1',
        email: 'ana@exemplo.com',
        name: 'Ana Souza',
        locale: 'en',
      },
    });
    await eventBus.publish({
      name: ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
      occurredAt: new Date(),
      payload: {
        kind: 'pending',
        userId: 'u-1',
        currentEmail: 'ana@exemplo.com',
        maskedNewEmail: 'n•••@exemplo.com',
        name: 'Ana Souza',
        locale: 'es',
      },
    });

    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][0].template).toBe(
      ACCOUNT_MAIL_TEMPLATES.PASSWORD_CHANGED_NOTICE,
    );
    expect(send.mock.calls[0][0].locale).toBe('en');
    expect(send.mock.calls[1][0].template).toBe(
      ACCOUNT_MAIL_TEMPLATES.EMAIL_CHANGE_NOTICE,
    );
    expect(send.mock.calls[1][0].locale).toBe('es');
  });
});
