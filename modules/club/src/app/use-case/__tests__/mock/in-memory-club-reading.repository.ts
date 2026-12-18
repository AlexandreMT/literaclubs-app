import { Result } from '@literaclubs/shared';
import {
  ClubErrors,
  type ClubReading,
  type ClubReadingRecordDTO,
  type ClubReadingRepository,
  type FindClubReadingQuery,
  type FindCurrentClubReadingsQuery,
} from '../../../../index';

/** The stored shape the read queries answer: stages by position, materials by `createdAt`, ISO instants. */
export function toReadingRecord(reading: ClubReading): ClubReadingRecordDTO {
  return {
    id: reading.id,
    clubId: reading.clubId,
    slug: reading.slug,
    workId: reading.props.workId,
    editionId: reading.props.editionId,
    totalPages: reading.totalPages,
    startsOn: reading.startsOn,
    concludedAt: reading.concludedAt?.toISOString() ?? null,
    createdBy: reading.props.createdBy,
    updatedAt: reading.updatedAt.toISOString(),
    stages: reading.stages.map((stage) => ({
      id: stage.id!,
      position: stage.position,
      pageFrom: stage.pageFrom,
      pageTo: stage.pageTo,
      chapterFrom: stage.chapterFrom,
      chapterTo: stage.chapterTo,
      discussionAt: stage.discussionAt.toISOString(),
    })),
    materials: [...reading.materials]
      .sort((left, right) => left.createdAt!.getTime() - right.createdAt!.getTime())
      .map((material) => ({
        id: material.id!,
        stageId: material.stageId,
        kind: material.kind,
        title: material.title,
        description: material.description,
        url: material.url,
        mediaId: material.mediaId,
        videoRole: material.videoRole ?? null,
        addedBy: material.addedBy,
        createdAt: material.createdAt!.toISOString(),
      })),
  };
}

/**
 * In-memory reading storage with the live-slug unique index and the optimistic `updatedAt` check;
 * `findReading` and `findCurrent` are the read queries over the same rows.
 */
export class InMemoryClubReadingRepository implements ClubReadingRepository {
  readonly items = new Map<string, ClubReading>();

  readonly findReading: FindClubReadingQuery = {
    execute: async (clubId: string, readingSlug: string): Promise<Result<ClubReadingRecordDTO | null>> => {
      const reading = this.live().find((candidate) => candidate.clubId === clubId && candidate.slug === readingSlug);
      return Result.ok(reading ? toReadingRecord(reading) : null);
    },
  };

  readonly findCurrent: FindCurrentClubReadingsQuery = {
    execute: async (clubId: string): Promise<Result<ClubReadingRecordDTO[]>> => {
      const current = this.live().filter((reading) => reading.clubId === clubId && reading.concludedAt === null);
      return Result.ok(current.map((reading) => ({ ...toReadingRecord(reading), materials: [] })));
    },
  };
  readonly createdSlugs: string[] = [];
  failOnSave?: string;
  /** Runs once at the start of the next `create`, to stand for another request writing first. */
  beforeNextCreate?: () => void;

  /** Stores a reading as is, without the unique check. */
  seed(reading: ClubReading): ClubReading {
    this.items.set(reading.id, reading);
    return reading;
  }

  get(id: string): ClubReading {
    const reading = this.items.get(id);
    if (!reading) {
      throw new Error(`Club reading ${id} not stored`);
    }
    return reading;
  }

  /** Stands for another manager saving the reading after it was loaded. */
  touch(id: string, updatedAt: Date): void {
    this.items.set(id, this.get(id).cloneWith({ updatedAt }).instance);
  }

  async create(reading: ClubReading): Promise<Result<void>> {
    const hook = this.beforeNextCreate;
    this.beforeNextCreate = undefined;
    hook?.();
    this.createdSlugs.push(reading.slug);
    if (this.slugTakenBy(reading)) {
      return Result.fail(ClubErrors.CLUB_READING_SLUG_TAKEN);
    }
    this.items.set(reading.id, reading);
    return Result.ok();
  }

  async save(reading: ClubReading, expectedUpdatedAt: Date): Promise<Result<void>> {
    if (this.failOnSave) {
      return Result.fail(this.failOnSave);
    }
    const stored = this.items.get(reading.id);
    if (!stored || stored.updatedAt.getTime() !== expectedUpdatedAt.getTime()) {
      return Result.fail(ClubErrors.CLUB_READING_CONFLICT);
    }
    if (this.slugTakenBy(reading)) {
      return Result.fail(ClubErrors.CLUB_READING_SLUG_TAKEN);
    }
    this.items.set(reading.id, reading);
    return Result.ok();
  }

  async findById(id: string): Promise<Result<ClubReading | null>> {
    return Result.ok(this.live().find((reading) => reading.id === id) ?? null);
  }

  async findLiveBySlug(clubId: string, slug: string): Promise<Result<ClubReading | null>> {
    return Result.ok(this.live().find((reading) => reading.clubId === clubId && reading.slug === slug) ?? null);
  }

  async findLiveSlugs(clubId: string, candidates: string[]): Promise<Result<string[]>> {
    const taken = new Set(
      this.live()
        .filter((reading) => reading.clubId === clubId)
        .map((reading) => reading.slug),
    );
    return Result.ok(candidates.filter((candidate) => taken.has(candidate)));
  }

  private slugTakenBy(reading: ClubReading): boolean {
    return (
      reading.deletedAt === null &&
      this.live().some(
        (other) => other.id !== reading.id && other.clubId === reading.clubId && other.slug === reading.slug,
      )
    );
  }

  private live(): ClubReading[] {
    return [...this.items.values()].filter((reading) => reading.deletedAt === null);
  }
}
