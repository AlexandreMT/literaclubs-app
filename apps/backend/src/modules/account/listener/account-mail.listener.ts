import { Injectable, Logger } from '@nestjs/common';
import {
  ACCOUNT_MAIL_TEMPLATES,
  type AccountEmailChangeRequestedEvent,
  type AccountPasswordChangedEvent,
} from '@literaclubs/account';
import { QueuedMailSender } from '../../notification';

/** The mail copy is pt-BR only for now; instants are shown in Brasília time (stored in UTC). */
const CHANGED_AT_FORMAT = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  dateStyle: 'long',
  timeStyle: 'short',
});

/** Sends the account notices when the account use cases publish their domain events. */
@Injectable()
export class AccountMailListener {
  private readonly logger = new Logger(AccountMailListener.name);

  constructor(private readonly mailSender: QueuedMailSender) {}

  async onPasswordChanged(event: AccountPasswordChangedEvent): Promise<void> {
    const sent = await this.mailSender.send({
      to: event.payload.email,
      template: ACCOUNT_MAIL_TEMPLATES.PASSWORD_CHANGED_NOTICE,
      params: {
        name: event.payload.name,
        changedAt: CHANGED_AT_FORMAT.format(event.occurredAt),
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
        params: {},
      });
      if (inUseSent.isFailure) allDelivered = false;
    }

    const requesterSent = await this.mailSender.send({
      to: payload.currentEmail,
      template: ACCOUNT_MAIL_TEMPLATES.EMAIL_CHANGE_NOTICE,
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
