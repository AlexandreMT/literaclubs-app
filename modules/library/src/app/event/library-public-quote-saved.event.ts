import type { DomainEvent } from '@literaclubs/shared';

export const LIBRARY_PUBLIC_QUOTE_SAVED_EVENT = 'library.public_quote_saved' as const;

export interface LibraryPublicQuoteSavedPayload {
  readonly accountId: string;
  readonly workId: string;
  readonly quoteId: string;
}

export type LibraryPublicQuoteSavedEvent = DomainEvent<
  typeof LIBRARY_PUBLIC_QUOTE_SAVED_EVENT,
  LibraryPublicQuoteSavedPayload
>;
