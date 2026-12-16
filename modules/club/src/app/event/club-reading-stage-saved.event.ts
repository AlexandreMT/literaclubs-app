import type { DomainEvent } from '@literaclubs/shared';

export const CLUB_READING_STAGE_SAVED_EVENT = 'club.reading_stage_saved' as const;

export interface ClubReadingStageSavedPayload {
  readonly clubId: string;
  readonly clubReadingId: string;
  readonly stageId: string;
  readonly position: number;
}

export type ClubReadingStageSavedEvent = DomainEvent<
  typeof CLUB_READING_STAGE_SAVED_EVENT,
  ClubReadingStageSavedPayload
>;
