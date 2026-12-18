import { Result, UseCase } from '@literaclubs/shared';
import type { GenresByIdsQuery } from '@literaclubs/catalog';
import { ClubErrors } from '../../club.errors';
import { type Club, ClubSlug, ClubStep, type ClubRepository, type ClubStepChanges } from '../../club';
import type { ClubDraftSaveDTO } from '../dto';
import { ClubCommandInput } from './club-command-input.service';
import type { ClubSlugClaim, ClubSlugResolver } from './club-slug-resolver.service';
import type { ClubViewAssembler } from './club-view-assembler.service';

/** The fields of one step, without the step name (distributes over the `ClubStepChanges` union). */
export type ClubStepFields = ClubStepChanges extends infer Changes
  ? Changes extends ClubStepChanges
    ? Omit<Changes, 'step'>
    : never
  : never;

export type SaveClubDraftStepInput = {
  userId: string;
  clubId: string;
  step: string;
  advance?: boolean;
  /** A suggested address the person accepted (identity step only). */
  slug?: string;
  changes: ClubStepFields;
  locale?: string;
};

/** Saves one wizard step of the creator's draft; a slug conflict never refuses the save. */
export class SaveClubDraftStep implements UseCase<SaveClubDraftStepInput, ClubDraftSaveDTO> {
  constructor(
    private readonly clubs: ClubRepository,
    private readonly genres: GenresByIdsQuery,
    private readonly slugs: ClubSlugResolver,
    private readonly views: ClubViewAssembler,
    private readonly locale: string,
    private readonly clock: () => Date,
  ) {}

  async execute(input: SaveClubDraftStepInput): Promise<Result<ClubDraftSaveDTO>> {
    const step = ClubCommandInput.parseStep(input.step);
    if (step.isFailure) return Result.fail(step.errors!);
    const owned = await ClubCommandInput.loadOwnedDraft(this.clubs, input.clubId, input.userId);
    if (owned.isFailure) return Result.fail(owned.errors!);
    const changed = this.applyStep(owned.instance, step.instance, input);
    if (changed.isFailure) return Result.fail(changed.errors!);
    const locale = input.locale ?? this.locale;
    const genres = await this.ensureGenresExist(changed.instance.props.genreIds, owned.instance.props.genreIds, locale);
    if (genres.isFailure) return Result.fail(genres.errors!);
    const settled = await this.settleSlug(owned.instance, changed.instance, step.instance, input.slug);
    if (settled.isFailure) return Result.fail(settled.errors!);

    const saved = await this.clubs.save(settled.instance.club);
    if (saved.isFailure) return Result.fail(saved.errors!);
    return this.toOutput(settled.instance, locale);
  }

  private applyStep(club: Club, step: ClubStep, input: SaveClubDraftStepInput): Result<Club> {
    const changes = { ...input.changes, step } as ClubStepChanges;
    return club.saveStep(changes, input.advance ?? true, this.clock());
  }

  /** Runs after the entity checked the count, so the catalog is never asked about more than the limit. */
  private async ensureGenresExist(genreIds: string[], previousIds: string[], locale: string): Promise<Result<void>> {
    const unchanged =
      genreIds.length === previousIds.length && genreIds.every((id, index) => id === previousIds[index]);
    if (genreIds.length === 0 || unchanged) return Result.ok();

    const found = await this.genres.execute(genreIds, locale);
    if (found.isFailure) return Result.fail(found.errors!);
    const known = new Set(found.instance.map((genre) => genre.id));
    return genreIds.every((id) => known.has(id)) ? Result.ok() : Result.fail(ClubErrors.GENRE_NOT_FOUND);
  }

  /**
   * Identity step only: an accepted slug, or the slug the name gives while the address follows the name (on a rename,
   * or on any save while the draft has no slug yet).
   */
  private async settleSlug(
    before: Club,
    after: Club,
    step: ClubStep,
    acceptedSlug: string | undefined,
  ): Promise<Result<ClubSlugClaim>> {
    const unchanged = Result.ok<ClubSlugClaim>({ club: after, slugConflict: null });
    if (step !== ClubStep.IDENTITY) return unchanged;

    if (acceptedSlug !== undefined) {
      const valid = ClubSlug.tryCreate(acceptedSlug);
      if (valid.isFailure) return Result.fail(valid.errors!);
      return this.slugs.claim(after, acceptedSlug, true, this.clock());
    }

    // A draft that never got an address (its name gave a taken one) keeps asking for it, even with the same name.
    const renamed = after.props.name !== before.props.name;
    const unaddressed = after.props.slug === null;
    if ((!renamed && !unaddressed) || after.props.slugCustomized) return unchanged;
    return this.slugs.claim(after, ClubSlug.fromName(after.props.name), false, this.clock());
  }

  private async toOutput(claim: ClubSlugClaim, locale: string): Promise<Result<ClubDraftSaveDTO>> {
    const view = await this.views.assemble(ClubCommandInput.toRecord(claim.club), locale);
    if (view.isFailure) return Result.fail(view.errors!);
    return Result.ok({ draft: view.instance, slugConflict: claim.slugConflict });
  }
}
