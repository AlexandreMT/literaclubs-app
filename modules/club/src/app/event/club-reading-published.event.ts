import type { DomainEvent } from '@literaclubs/shared';

export const CLUB_READING_PUBLISHED_EVENT = 'club.reading_published' as const;

export interface ClubReadingPublishedPayload {
  readonly clubId: string;
  readonly clubReadingId: string;
  readonly workId: string;
}

export type ClubReadingPublishedEvent = DomainEvent<typeof CLUB_READING_PUBLISHED_EVENT, ClubReadingPublishedPayload>;
