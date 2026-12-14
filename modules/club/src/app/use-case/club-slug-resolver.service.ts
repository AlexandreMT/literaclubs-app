import { Id, Result } from '@literaclubs/shared';
import { CLUB_SLUG_MAX_LENGTH } from '../../club.constant';
import { type Club, ClubSlug, ClubSlugSuggester, type ClubRepository } from '../../club';
import type { SlugConflictDTO } from '../dto';

export type ClubSlugResolution = { free: true } | { free: false; suggestion: string };

/** The club after a slug claim: with the slug when it was free, unchanged with the conflict otherwise. */
export type ClubSlugClaim = { club: Club; slugConflict: SlugConflictDTO | null };

const RANDOM_SUFFIX_LENGTH = 6;

/** Decides whether a club may take an address and, when not, which free one to suggest. */
export class ClubSlugResolver {
  constructor(private readonly clubs: ClubRepository) {}

  /** Free when nobody but `clubId` holds it and it is not reserved; one repository call for every candidate. */
  async resolve(input: {
    candidate: string;
    clubId: string | null;
    city: string | null;
  }): Promise<Result<ClubSlugResolution>> {
    const suggestions = ClubSlugSuggester.candidates(input.candidate, input.city);
    const holders = await this.clubs.findSlugHolders([input.candidate, ...suggestions]);
    if (holders.isFailure) return Result.fail(holders.errors!);

    const taken = new Set(
      holders.instance.filter((holder) => holder.clubId !== input.clubId).map((holder) => holder.slug),
    );
    if (!taken.has(input.candidate) && !ClubSlug.isReserved(input.candidate)) {
      return Result.ok<ClubSlugResolution>({ free: true });
    }

    const suggestion = suggestions.find((candidate) => !taken.has(candidate)) ?? this.randomSuggestion(input.candidate);
    return Result.ok<ClubSlugResolution>({ free: false, suggestion });
  }

  /** Assigns `candidate` when free for `club`; otherwise keeps the club as is and answers the conflict. */
  async claim(club: Club, candidate: string, customized: boolean, now: Date): Promise<Result<ClubSlugClaim>> {
    const resolution = await this.resolve({ candidate, clubId: club.id, city: club.props.city });
    if (resolution.isFailure) return Result.fail(resolution.errors!);
    if (!resolution.instance.free) {
      return Result.ok({ club, slugConflict: { slug: candidate, suggestion: resolution.instance.suggestion } });
    }

    const assigned = club.assignSlug(candidate, customized, now);
    if (assigned.isFailure) return Result.fail(assigned.errors!);
    return Result.ok({ club: assigned.instance, slugConflict: null });
  }

  private randomSuggestion(base: string): string {
    const head = base.slice(0, CLUB_SLUG_MAX_LENGTH - RANDOM_SUFFIX_LENGTH - 1).replace(/-+$/, '');
    return `${head}-${Id.createUUID().slice(0, RANDOM_SUFFIX_LENGTH)}`;
  }
}
