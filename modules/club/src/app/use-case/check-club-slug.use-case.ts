import { Result, UseCase } from '@literaclubs/shared';
import { type Club, ClubSlug, type ClubRepository } from '../../club';
import type { SlugAvailabilityDTO } from '../dto';
import type { ClubSlugResolution, ClubSlugResolver } from './club-slug-resolver.service';

export type CheckClubSlugInput = { userId: string; slug: string };

/** Says whether an address is free for the person; their own open draft holding it counts as free. */
export class CheckClubSlug implements UseCase<CheckClubSlugInput, SlugAvailabilityDTO> {
  constructor(
    private readonly clubs: ClubRepository,
    private readonly slugs: ClubSlugResolver,
  ) {}

  async execute(input: CheckClubSlugInput): Promise<Result<SlugAvailabilityDTO>> {
    const slug = ClubSlug.tryCreate(input.slug);
    if (slug.isFailure) return Result.fail(slug.errors!);
    const draft = await this.clubs.findOpenDraftOf(input.userId);
    if (draft.isFailure) return Result.fail(draft.errors!);
    const resolution = await this.resolve(slug.instance.value, draft.instance);
    if (resolution.isFailure) return Result.fail(resolution.errors!);

    return Result.ok(this.toOutput(slug.instance.value, resolution.instance));
  }

  private resolve(slug: string, draft: Club | null): Promise<Result<ClubSlugResolution>> {
    return this.slugs.resolve({ candidate: slug, clubId: draft?.id ?? null, city: draft?.props.city ?? null });
  }

  private toOutput(slug: string, resolution: ClubSlugResolution): SlugAvailabilityDTO {
    return resolution.free
      ? { slug, available: true, suggestion: null }
      : { slug, available: false, suggestion: resolution.suggestion };
  }
}
