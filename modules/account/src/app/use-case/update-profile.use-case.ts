import { CountryCodeErrors, PersonNameErrors, Result, UseCase } from '@literaclubs/shared';
import { CityNameErrors, Profile, ProfileBioErrors, ProfileErrors, ProfileRepository } from '../../profile';
import { UserErrors } from '../../user';

export const UpdateProfileErrors = {
  ACCOUNT_NOT_FOUND: UserErrors.ACCOUNT_NOT_FOUND,
  INVALID_PROFILE_SECTION: 'INVALID_PROFILE_SECTION',
  ...PersonNameErrors,
  ...ProfileBioErrors,
  ...CityNameErrors,
  ...CountryCodeErrors,
  ...ProfileErrors,
} as const;

export type UpdateProfileInput =
  | { userId: string; section: 'about'; name: string; bio?: string | null }
  | { userId: string; section: 'location'; countryCode?: string | null; city?: string | null; languages?: string[] };

export class UpdateProfile implements UseCase<UpdateProfileInput, void> {
  constructor(private readonly profileRepository: ProfileRepository) {}

  async execute(input: UpdateProfileInput): Promise<Result<void>> {
    const section = this.ensureKnownSection(input);
    if (section.isFailure) return Result.fail(section.errors!);
    const profile = await this.load(input.userId);
    if (profile.isFailure) return Result.fail(profile.errors!);
    const changed = this.apply(profile.instance, input);
    if (changed.isFailure) return Result.fail(changed.errors!);
    return this.profileRepository.update(changed.instance);
  }

  private ensureKnownSection(input: UpdateProfileInput): Result<void> {
    const section: unknown = input?.section;
    if (section !== 'about' && section !== 'location') return Result.fail(UpdateProfileErrors.INVALID_PROFILE_SECTION);
    return Result.ok();
  }

  private async load(userId: string): Promise<Result<Profile>> {
    const found = await this.profileRepository.findById(userId);
    if (found.isFailure) return Result.fail(found.errors!);
    if (!found.instance) return Result.fail(UpdateProfileErrors.ACCOUNT_NOT_FOUND);
    return Result.ok(found.instance);
  }

  private apply(profile: Profile, input: UpdateProfileInput): Result<Profile> {
    if (input.section === 'about') return profile.describe({ name: input.name, bio: input.bio });
    return profile.relocate({ countryCode: input.countryCode, city: input.city, languages: input.languages });
  }
}
