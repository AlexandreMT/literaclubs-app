import type { AppLocaleCode, DomainEvent } from '@literaclubs/shared';

export const ACCOUNT_PASSWORD_CHANGED_EVENT = 'account.password_changed' as const;

export interface AccountPasswordChangedPayload {
  readonly userId: string;
  readonly email: string;
  readonly name: string;
  readonly locale: AppLocaleCode;
  readonly timeZone?: string;
}

export type AccountPasswordChangedEvent = DomainEvent<
  typeof ACCOUNT_PASSWORD_CHANGED_EVENT,
  AccountPasswordChangedPayload
>;
