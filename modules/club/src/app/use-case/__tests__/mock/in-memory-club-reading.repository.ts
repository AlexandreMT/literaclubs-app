import { Result } from '@literaclubs/shared';
import { ClubErrors, type ClubReading, type ClubReadingRepository } from '../../../../index';

/** In-memory reading storage with the live-slug unique index and the optimistic `updatedAt` check. */
export class InMemoryClubReadingRepository implements ClubReadingRepository {
  readonly items = new Map<string, ClubReading>();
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
