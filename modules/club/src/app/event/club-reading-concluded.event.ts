import type { DomainEvent } from '@literaclubs/shared';

export const CLUB_READING_CONCLUDED_EVENT = 'club.reading_concluded' as const;

export interface ClubReadingConcludedPayload {
  readonly clubId: string;
  readonly clubReadingId: string;
}

export type ClubReadingConcludedEvent = DomainEvent<typeof CLUB_READING_CONCLUDED_EVENT, ClubReadingConcludedPayload>;
