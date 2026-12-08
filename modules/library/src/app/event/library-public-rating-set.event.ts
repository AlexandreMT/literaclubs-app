import type { DomainEvent } from '@literaclubs/shared';

export const LIBRARY_PUBLIC_RATING_SET_EVENT = 'library.public_rating_set' as const;

export interface LibraryPublicRatingSetPayload {
  readonly accountId: string;
  readonly workId: string;
  readonly readingId: string;
  readonly rating: number;
}

export type LibraryPublicRatingSetEvent = DomainEvent<
  typeof LIBRARY_PUBLIC_RATING_SET_EVENT,
  LibraryPublicRatingSetPayload
>;
