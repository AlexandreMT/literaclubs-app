import type { AppLocaleCode, DomainEvent } from '@literaclubs/shared';

export const ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT = 'account.email_change_requested' as const;

export type AccountEmailChangeRequestedPayload =
  | {
      readonly kind: 'pending';
      readonly userId: string;
      readonly currentEmail: string;
      readonly maskedNewEmail: string;
      readonly name: string;
      readonly locale: AppLocaleCode;
    }
  | {
      readonly kind: 'in_use';
      readonly userId: string;
      readonly currentEmail: string;
      readonly targetEmail: string;
      readonly maskedNewEmail: string;
      readonly name: string;
      readonly locale: AppLocaleCode;
      readonly targetLocale: AppLocaleCode;
    };

export type AccountEmailChangeRequestedEvent = DomainEvent<
  typeof ACCOUNT_EMAIL_CHANGE_REQUESTED_EVENT,
  AccountEmailChangeRequestedPayload
>;
