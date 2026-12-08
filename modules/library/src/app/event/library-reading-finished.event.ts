import type { DomainEvent } from '@literaclubs/shared';

export const LIBRARY_READING_FINISHED_EVENT = 'library.reading_finished' as const;

export interface LibraryReadingFinishedPayload {
  readonly accountId: string;
  readonly workId: string;
  readonly readingId: string;
  readonly clubReadingId?: string;
  readonly finishedOn?: string;
}

export type LibraryReadingFinishedEvent = DomainEvent<
  typeof LIBRARY_READING_FINISHED_EVENT,
  LibraryReadingFinishedPayload
>;
