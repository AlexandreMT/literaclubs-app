import type { DomainEvent, DomainEventPublisher } from '@literaclubs/shared';
import type { ClubReading } from '../../club-reading';
import {
  CLUB_READING_CONCLUDED_EVENT,
  CLUB_READING_MATERIAL_ADDED_EVENT,
  CLUB_READING_PUBLISHED_EVENT,
  CLUB_READING_STAGE_SAVED_EVENT,
  type ClubReadingConcludedEvent,
  type ClubReadingMaterialAddedEvent,
  type ClubReadingPublishedEvent,
  type ClubReadingStageSavedEvent,
} from '../event';

/** Domain event builders and the best-effort publishing helper for club commands. */
export class ClubEvents {
  static async publishBestEffort(publisher: DomainEventPublisher, events: readonly DomainEvent[]): Promise<void> {
    if (events.length === 0) {
      return;
    }
    try {
      await publisher.publishAll(events);
    } catch {
      // Publishing is best-effort after persistence and must never fail the command.
    }
  }

  static readingPublished(reading: ClubReading, occurredAt: Date): ClubReadingPublishedEvent {
    return {
      name: CLUB_READING_PUBLISHED_EVENT,
      occurredAt,
      payload: { clubId: reading.clubId, clubReadingId: reading.id, workId: reading.props.workId },
    };
  }

  static readingStageSaved(
    reading: ClubReading,
    stage: { id: string; position: number },
    occurredAt: Date,
  ): ClubReadingStageSavedEvent {
    return {
      name: CLUB_READING_STAGE_SAVED_EVENT,
      occurredAt,
      payload: { clubId: reading.clubId, clubReadingId: reading.id, stageId: stage.id, position: stage.position },
    };
  }

  static readingConcluded(reading: ClubReading, occurredAt: Date): ClubReadingConcludedEvent {
    return {
      name: CLUB_READING_CONCLUDED_EVENT,
      occurredAt,
      payload: { clubId: reading.clubId, clubReadingId: reading.id },
    };
  }

  static readingMaterialAdded(
    reading: ClubReading,
    material: { id: string; stageId: string | null },
    occurredAt: Date,
  ): ClubReadingMaterialAddedEvent {
    return {
      name: CLUB_READING_MATERIAL_ADDED_EVENT,
      occurredAt,
      payload: {
        clubId: reading.clubId,
        clubReadingId: reading.id,
        materialId: material.id,
        ...(material.stageId === null ? {} : { stageId: material.stageId }),
      },
    };
  }
}
