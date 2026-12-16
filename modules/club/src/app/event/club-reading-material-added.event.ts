import type { DomainEvent } from '@literaclubs/shared';

export const CLUB_READING_MATERIAL_ADDED_EVENT = 'club.reading_material_added' as const;

export interface ClubReadingMaterialAddedPayload {
  readonly clubId: string;
  readonly clubReadingId: string;
  readonly materialId: string;
  /** Absent for a material of the whole reading. */
  readonly stageId?: string;
}

export type ClubReadingMaterialAddedEvent = DomainEvent<
  typeof CLUB_READING_MATERIAL_ADDED_EVENT,
  ClubReadingMaterialAddedPayload
>;
