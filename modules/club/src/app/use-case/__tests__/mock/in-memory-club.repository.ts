import { Result } from '@literaclubs/shared';
import {
  Club,
  ClubCommandInput,
  ClubErrors,
  ClubStatus,
  type ClubRecordDTO,
  type ClubRepository,
  type FindClubBySlugQuery,
  type FindOpenClubDraftQuery,
} from '../../../../index';
import type { Snapshottable } from './in-memory-transaction.manager';

/** In-memory club storage; `findBySlug` and `findOpenDraft` are the two read queries over the same rows. */
export class InMemoryClubRepository implements ClubRepository, Snapshottable {
  readonly items = new Map<string, Club>();
  findSlugHoldersCalls: string[][] = [];
  failOnCreate?: string;
  failOnSave?: string;

  readonly findBySlug: FindClubBySlugQuery = {
    execute: async (slug: string): Promise<Result<ClubRecordDTO | null>> => {
      const club = this.live().find((candidate) => candidate.props.slug === slug);
      return Result.ok(club ? ClubCommandInput.toRecord(club) : null);
    },
  };

  readonly findOpenDraft: FindOpenClubDraftQuery = {
    execute: async (creatorId: string): Promise<Result<ClubRecordDTO | null>> => {
      const club = this.openDraftOf(creatorId);
      return Result.ok(club ? ClubCommandInput.toRecord(club) : null);
    },
  };

  /** Stores a club as is, without the unique checks. */
  seed(club: Club): Club {
    this.items.set(club.id, club);
    return club;
  }

  get(id: string): Club {
    const club = this.items.get(id);
    if (!club) {
      throw new Error(`Club ${id} not stored`);
    }
    return club;
  }

  async create(club: Club): Promise<Result<void>> {
    if (this.failOnCreate) {
      return Result.fail(this.failOnCreate);
    }
    if (this.openDraftOf(club.creatorId)) {
      return Result.fail(ClubErrors.CLUB_DRAFT_EXISTS);
    }
    return this.write(club);
  }

  async save(club: Club): Promise<Result<void>> {
    if (this.failOnSave) {
      return Result.fail(this.failOnSave);
    }
    return this.write(club);
  }

  async findById(id: string): Promise<Result<Club | null>> {
    return Result.ok(this.live().find((club) => club.id === id) ?? null);
  }

  async findOpenDraftOf(creatorId: string): Promise<Result<Club | null>> {
    return Result.ok(this.openDraftOf(creatorId));
  }

  async findSlugHolders(slugs: string[]): Promise<Result<{ slug: string; clubId: string }[]>> {
    this.findSlugHoldersCalls.push([...slugs]);
    return Result.ok(
      this.live()
        .filter((club) => club.props.slug !== null && slugs.includes(club.props.slug))
        .map((club) => ({ slug: club.props.slug!, clubId: club.id })),
    );
  }

  snapshot(): () => void {
    const saved = new Map(this.items);
    return () => {
      this.items.clear();
      saved.forEach((value, key) => this.items.set(key, value));
    };
  }

  private write(club: Club): Result<void> {
    const slug = club.props.slug;
    const taken = this.live().some((other) => other.id !== club.id && slug !== null && other.props.slug === slug);
    if (taken) {
      return Result.fail(ClubErrors.CLUB_SLUG_TAKEN);
    }
    this.items.set(club.id, club);
    return Result.ok();
  }

  private live(): Club[] {
    return [...this.items.values()].filter((club) => club.deletedAt === null);
  }

  private openDraftOf(creatorId: string): Club | null {
    return this.live().find((club) => club.creatorId === creatorId && club.status === ClubStatus.DRAFT) ?? null;
  }
}
