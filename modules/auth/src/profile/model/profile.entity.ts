import {
  CountryCode,
  Entity,
  EntityProps,
  Id,
  LanguageCode,
  LanguageCodeErrors,
  PersonName,
  Result,
  Text,
  Url,
} from '@literaclubs/shared';
import { CityName } from './city-name.vo';
import { ProfileBio } from './profile-bio.vo';

export const PROFILE_MAX_LANGUAGES = 10;

export const ProfileErrors = {
  INVALID_LANGUAGE_CODE: LanguageCodeErrors.INVALID_LANGUAGE_CODE,
  TOO_MANY_LANGUAGES: 'TOO_MANY_LANGUAGES',
} as const;

const { TOO_MANY_LANGUAGES, INVALID_LANGUAGE_CODE } = ProfileErrors;

export interface ProfileProps extends EntityProps {
  name: string;
  avatarUrl?: string;
  bio?: string;
  countryCode?: string;
  city?: string;
  // ISO 639-1, no duplicates, in the order the user chose
  languages?: string[];
}

export class Profile extends Entity<Profile, ProfileProps> {
  private constructor(props: ProfileProps) {
    super(props);
  }

  static create(props: ProfileProps): Profile {
    const result = Profile.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: ProfileProps): Result<Profile> {
    const id = Id.tryCreate(props.id!);
    const name = PersonName.tryCreate(props.name);
    const avatarUrl = props.avatarUrl === undefined ? undefined : Url.tryCreate(props.avatarUrl);
    const bio = Profile.optionalText(ProfileBio, props.bio);
    const city = Profile.optionalText(CityName, props.city);
    const countryCode = Profile.optionalCountry(props.countryCode);
    const languages = Profile.languagesOf(props.languages);

    const present = [avatarUrl, bio, city, countryCode].filter((part) => part !== undefined);
    const combined = Result.combine([id, name, languages, ...present]);
    if (combined.isFailure) return Result.fail(combined.errors!);

    return Result.ok(
      new Profile({
        ...props,
        id: id.instance.value,
        name: name.instance.value,
        avatarUrl: avatarUrl?.instance.value,
        bio: bio?.instance.value,
        countryCode: countryCode?.instance.value,
        city: city?.instance.value,
        languages: languages.instance,
      }),
    );
  }

  // `describe` is the "about" section: name and bio. An empty or null bio clears it.
  // An omitted bio keeps the current one.
  describe(about: { name: string; bio?: string | null }): Result<Profile> {
    return this.cloneWith({
      name: about.name,
      ...(about.bio === undefined ? {} : { bio: about.bio ?? undefined }),
    });
  }

  // `relocate` is the "location" section. Empty or null country and city clear them.
  // An omitted field keeps its current value; null or empty clears country and city, and [] clears the languages.
  relocate(location: { countryCode?: string | null; city?: string | null; languages?: string[] }): Result<Profile> {
    return this.cloneWith({
      ...(location.countryCode === undefined ? {} : { countryCode: location.countryCode ?? undefined }),
      ...(location.city === undefined ? {} : { city: location.city ?? undefined }),
      ...(location.languages === undefined ? {} : { languages: location.languages }),
    });
  }

  get name(): string {
    return this.props.name;
  }

  get avatarUrl(): string | undefined {
    return this.props.avatarUrl;
  }

  get bio(): string | undefined {
    return this.props.bio;
  }

  get countryCode(): string | undefined {
    return this.props.countryCode;
  }

  get city(): string | undefined {
    return this.props.city;
  }

  get languages(): string[] {
    return this.props.languages ?? [];
  }

  private static isBlank(value: unknown): boolean {
    return value === undefined || value === null || (typeof value === 'string' && value.trim() === '');
  }

  private static optionalText(type: typeof Text, value: string | undefined): Result<Text> | undefined {
    return Profile.isBlank(value) ? undefined : type.tryCreate(value!);
  }

  private static optionalCountry(value: string | undefined): Result<CountryCode> | undefined {
    return Profile.isBlank(value) ? undefined : CountryCode.tryCreate(value!);
  }

  private static languagesOf(values: unknown): Result<string[]> {
    if (values === undefined || values === null) return Result.ok([]);
    if (!Array.isArray(values)) return Result.fail(INVALID_LANGUAGE_CODE);
    const parsed = Result.combine(values.map((value) => LanguageCode.tryCreate(value)));
    if (parsed.isFailure) return Result.fail(parsed.errors!);
    const unique = [...new Set(values.map((value) => LanguageCode.create(value).value))];
    if (unique.length > PROFILE_MAX_LANGUAGES) return Result.fail(TOO_MANY_LANGUAGES);
    return Result.ok(unique);
  }
}
