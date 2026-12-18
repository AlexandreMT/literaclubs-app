import { Injectable, Logger } from '@nestjs/common';
import {
  ACCOUNT_MAIL_TEMPLATES,
  type AccountEmailChangeRequestedEvent,
  type AccountPasswordChangedEvent,
} from '@literaclubs/account';
import type { AppLocaleCode } from '@literaclubs/shared';
import { QueuedMailSender } from '../../notification';

function formatChangedAt(
  occurredAt: Date,
  locale: AppLocaleCode,
  timeZone?: string,
): string {
  return new Intl.DateTimeFormat(locale, {
    timeZone: timeZone ?? 'UTC',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(occurredAt);
}

/** Sends the account notices when the account use cases publish their domain events. */
@Injectable()
export class AccountMailListener {
  private readonly logger = new Logger(AccountMailListener.name);

  constructor(private readonly mailSender: QueuedMailSender) {}

  async onPasswordChanged(event: AccountPasswordChangedEvent): Promise<void> {
    const sent = await this.mailSender.send({
      to: event.payload.email,
      template: ACCOUNT_MAIL_TEMPLATES.PASSWORD_CHANGED_NOTICE,
      locale: event.payload.locale,
      params: {
        name: event.payload.name,
        changedAt: formatChangedAt(
          event.occurredAt,
          event.payload.locale,
          event.payload.timeZone,
        ),
      },
    });
    if (sent.isFailure) {
      this.logger.warn(
        `Password change notice not delivered (user ${event.payload.userId})`,
      );
    }
  }

  async onEmailChangeRequested(
    event: AccountEmailChangeRequestedEvent,
  ): Promise<void> {
    const { payload } = event;
    let allDelivered = true;

    if (payload.kind === 'in_use') {
      const inUseSent = await this.mailSender.send({
        to: payload.targetEmail,
        template: ACCOUNT_MAIL_TEMPLATES.EMAIL_IN_USE_NOTICE,
        locale: payload.targetLocale,
        params: {},
      });
      if (inUseSent.isFailure) allDelivered = false;
    }

    const requesterSent = await this.mailSender.send({
      to: payload.currentEmail,
      template: ACCOUNT_MAIL_TEMPLATES.EMAIL_CHANGE_NOTICE,
      locale: payload.locale,
      params: { name: payload.name, maskedEmail: payload.maskedNewEmail },
    });
    if (requesterSent.isFailure) allDelivered = false;

    // The message names neither recipient nor path (pending/in_use) to preserve LC-23 privacy.
    if (!allDelivered) {
      this.logger.warn(
        `E-mail change notice not delivered (user ${payload.userId})`,
      );
    }
  }
}
