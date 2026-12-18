import {
  CountryCode,
  EmbeddedVideo,
  Entity,
  EntityProps,
  Id,
  LanguageCode,
  Result,
  TimeZone,
} from '@literaclubs/shared';
import { CLUB_GENRES_MAX } from '../../club.constant';
import { ClubErrors } from '../../club.errors';
import { AccessModel } from './access-model.enum';
import { AgeRange } from './age-range.enum';
import { ClubAudience } from './club-audience.vo';
import { ClubCity } from './club-city.vo';
import { ClubDescription } from './club-description.vo';
import { ClubFormat } from './club-format.enum';
import { ClubName } from './club-name.vo';
import { ClubRules } from './club-rules.vo';
import { ClubSlug } from './club-slug.vo';
import { ClubStatus } from './club-status.enum';
import { CLUB_STEP_ORDER, ClubStep, nextClubStep } from './club-step.enum';
import { ClubType } from './club-type.enum';
import { ClubVisibility } from './club-visibility.enum';
import { JoinPolicy } from './join-policy.enum';
import { MeetingCadence } from './meeting-cadence.enum';
import { MemberLimit } from './member-limit.vo';

export interface ClubProps extends EntityProps {
  slug: string | null;
  slugCustomized: boolean;
  name: string;
  description: string | null;
  coverMediaId: string | null;
  introVideoUrl: string | null;
  clubType: ClubType | null;
  genreIds: string[];
  primaryLanguage: string | null;
  countryCode: string | null;
  city: string | null;
  audience: string | null;
  ageRange: AgeRange;
  format: ClubFormat | null;
  meetingCadence: MeetingCadence | null;
  timeZone: string | null;
  visibility: ClubVisibility | null;
  joinPolicy: JoinPolicy | null;
  memberLimit: number | null;
  rules: string | null;
  accessModel: AccessModel;
  memberCount: number;
  status: ClubStatus;
  furthestStep: ClubStep;
  creatorId: string;
  publishedAt: Date | null;
}

export type ClubRequiredField =
  | 'slug'
  | 'name'
  | 'description'
  | 'clubType'
  | 'primaryLanguage'
  | 'countryCode'
  | 'format'
  | 'meetingCadence'
  | 'timeZone'
  | 'visibility'
  | 'joinPolicy'
  | 'rules';

export type ClubStepChanges =
  | { step: 'identity'; name?: string; description?: string | null; introVideoUrl?: string | null }
  | {
      step: 'audience';
      clubType?: string | null;
      genreIds?: string[];
      primaryLanguage?: string | null;
      countryCode?: string | null;
      city?: string | null;
      audience?: string | null;
      ageRange?: string;
    }
  | { step: 'meetings'; format?: string | null; meetingCadence?: string | null; timeZone?: string | null }
  | {
      step: 'access';
      visibility?: string | null;
      joinPolicy?: string | null;
      memberLimit?: number | null;
      rules?: string | null;
    }
  | { step: 'review' };

const REQUIRED_FIELDS: readonly ClubRequiredField[] = [
  'slug',
  'name',
  'description',
  'clubType',
  'primaryLanguage',
  'countryCode',
  'format',
  'meetingCadence',
  'timeZone',
  'visibility',
  'joinPolicy',
  'rules',
];

function parseEnum<T extends string>(enumObject: Record<string, T>, raw: unknown, errorCode: string): Result<T> {
  const match = Object.values(enumObject).find((candidate) => candidate === raw);
  return match === undefined ? Result.fail(errorCode) : Result.ok(match);
}

function optionalEnum<T extends string>(
  enumObject: Record<string, T>,
  raw: unknown,
  errorCode: string,
): Result<T | null> {
  return raw === null || raw === undefined ? Result.ok<T | null>(null) : parseEnum(enumObject, raw, errorCode);
}

function optionalValue<Raw, Out>(
  raw: Raw | null | undefined,
  tryCreate: (value: Raw) => Result<Out>,
): Result<Out | null> {
  return raw === null || raw === undefined ? Result.ok<Out | null>(null) : tryCreate(raw);
}

function validateGenres(genreIds: string[]): Result<void> {
  if (!Array.isArray(genreIds)) {
    return Result.fail(ClubErrors.CLUB_GENRE_LIMIT);
  }
  if (genreIds.length > CLUB_GENRES_MAX) {
    return Result.fail(ClubErrors.CLUB_GENRE_LIMIT);
  }
  if (new Set(genreIds).size !== genreIds.length) {
    return Result.fail(ClubErrors.CLUB_GENRE_DUPLICATE);
  }
  return Result.combine(genreIds.map((genreId) => Id.tryCreate(genreId))).isFailure
    ? Result.fail('INVALID_ID')
    : Result.ok();
}

/** Trims; a blank text becomes `null`; `undefined` stays `undefined` (untouched). */
function text(raw: string | null | undefined): string | null | undefined {
  if (raw === undefined || raw === null) {
    return raw;
  }
  if (typeof raw !== 'string') {
    return raw;
  }
  const trimmed = raw.trim();
  return trimmed === '' ? null : trimmed;
}

function code(raw: string | null | undefined, normalize: (value: string) => string): string | null | undefined {
  const trimmed = text(raw);
  return typeof trimmed === 'string' ? normalize(trimmed) : trimmed;
}

/** Drops the keys left `undefined`, so `cloneWith` leaves those fields untouched. */
function defined<T extends object>(changes: T): Partial<T> {
  return Object.fromEntries(Object.entries(changes).filter(([, value]) => value !== undefined)) as Partial<T>;
}

/** A book club: a draft the creator fills in step by step, then a published club. */
export class Club extends Entity<Club, ClubProps> {
  private constructor(props: ClubProps) {
    super(props);
  }

  static create(props: ClubProps): Club {
    const result = Club.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: ClubProps): Result<Club> {
    const id = Id.tryCreate(props.id);
    const creatorId = Id.tryCreate(props.creatorId);
    const coverMediaId = optionalValue(props.coverMediaId, (value: string) => Id.tryCreate(value));
    const introVideo = optionalValue(props.introVideoUrl, (value: string) => EmbeddedVideo.tryCreate(value));
    const slug = optionalValue(props.slug, ClubSlug.tryCreate);
    const name = ClubName.tryCreate(props.name);
    const description = optionalValue(props.description, (value: string) => ClubDescription.tryCreate(value));
    const clubType = optionalEnum(ClubType, props.clubType, ClubErrors.CLUB_TYPE_INVALID);
    const genres = validateGenres(props.genreIds);
    const primaryLanguage = optionalValue(props.primaryLanguage, (value: string) => LanguageCode.tryCreate(value));
    const countryCode = optionalValue(props.countryCode, (value: string) => CountryCode.tryCreate(value));
    const city = optionalValue(props.city, (value: string) => ClubCity.tryCreate(value));
    const audience = optionalValue(props.audience, (value: string) => ClubAudience.tryCreate(value));
    const ageRange = parseEnum(AgeRange, props.ageRange, ClubErrors.CLUB_AGE_RANGE_INVALID);
    const format = optionalEnum(ClubFormat, props.format, ClubErrors.CLUB_FORMAT_INVALID);
    const meetingCadence = optionalEnum(MeetingCadence, props.meetingCadence, ClubErrors.CLUB_MEETING_CADENCE_INVALID);
    const timeZone = optionalValue(props.timeZone, (value: string) => TimeZone.tryCreate(value));
    const visibility = optionalEnum(ClubVisibility, props.visibility, ClubErrors.CLUB_VISIBILITY_INVALID);
    const joinPolicy = optionalEnum(JoinPolicy, props.joinPolicy, ClubErrors.CLUB_JOIN_POLICY_INVALID);
    const memberLimit = optionalValue(props.memberLimit, MemberLimit.tryCreate);
    const rules = optionalValue(props.rules, (value: string) => ClubRules.tryCreate(value));
    const accessModel = parseEnum(AccessModel, props.accessModel, 'ACCESS_MODEL_INVALID');
    const status = parseEnum(ClubStatus, props.status, 'CLUB_STATUS_INVALID');
    const furthestStep = parseEnum(ClubStep, props.furthestStep, ClubErrors.CLUB_STEP_INVALID);

    const fields = Result.combine([
      id,
      creatorId,
      coverMediaId,
      introVideo,
      slug,
      name,
      description,
      clubType,
      genres,
      primaryLanguage,
      countryCode,
      city,
      audience,
      ageRange,
      format,
      meetingCadence,
      timeZone,
      visibility,
      joinPolicy,
      memberLimit,
      rules,
      accessModel,
      status,
      furthestStep,
    ]);
    if (fields.isFailure) {
      return Result.fail(fields.errors!);
    }

    return Result.ok(
      new Club({
        ...props,
        id: id.instance.value,
        creatorId: creatorId.instance.value,
        introVideoUrl: introVideo.instance?.value ?? null,
        genreIds: [...props.genreIds],
      }),
    );
  }

  /** A new draft: only the name (and maybe an address) is known. */
  static startDraft(input: { creatorId: string; name: string; slug: string | null; now: Date }): Result<Club> {
    return Club.tryCreate({
      id: Id.createUUID(),
      slug: input.slug,
      slugCustomized: false,
      name: typeof input.name === 'string' ? input.name.trim() : input.name,
      description: null,
      coverMediaId: null,
      introVideoUrl: null,
      clubType: null,
      genreIds: [],
      primaryLanguage: null,
      countryCode: null,
      city: null,
      audience: null,
      ageRange: AgeRange.ALL,
      format: null,
      meetingCadence: null,
      timeZone: null,
      visibility: null,
      joinPolicy: null,
      memberLimit: null,
      rules: null,
      accessModel: AccessModel.FREE,
      memberCount: 0,
      status: ClubStatus.DRAFT,
      furthestStep: ClubStep.IDENTITY,
      creatorId: input.creatorId,
      publishedAt: null,
      createdAt: input.now,
      updatedAt: input.now,
    });
  }

  get status(): ClubStatus {
    return this.props.status;
  }

  get creatorId(): string {
    return this.props.creatorId;
  }

  isCreatedBy(userId: string): boolean {
    return this.props.creatorId === userId;
  }

  /** Saves one wizard step; `undefined` leaves a field alone, `null` or a blank text clears it. */
  saveStep(changes: ClubStepChanges, advance: boolean, now: Date): Result<Club> {
    if (this.props.status !== ClubStatus.DRAFT) {
      return Result.fail(ClubErrors.CLUB_NOT_DRAFT);
    }

    const furthestStep = advance ? this.furtherStep(nextClubStep(changes.step as ClubStep)) : this.props.furthestStep;
    return this.cloneWith({ ...defined(this.fieldsOf(changes)), furthestStep, updatedAt: now });
  }

  assignSlug(slug: string, customized: boolean, now: Date): Result<Club> {
    return this.cloneWith({ slug, slugCustomized: customized, updatedAt: now });
  }

  changeCover(mediaId: string | null, now: Date): Result<Club> {
    if (this.props.status !== ClubStatus.DRAFT) {
      return Result.fail(ClubErrors.CLUB_NOT_DRAFT);
    }
    return this.cloneWith({ coverMediaId: mediaId, updatedAt: now });
  }

  missingRequiredFields(): ClubRequiredField[] {
    return REQUIRED_FIELDS.filter((field) => {
      const value = this.props[field];
      return value === null || value === undefined || value === '';
    });
  }

  publish(now: Date): Result<Club> {
    if (this.props.status !== ClubStatus.DRAFT) {
      return Result.fail(ClubErrors.CLUB_NOT_DRAFT);
    }
    if (this.missingRequiredFields().length > 0) {
      return Result.fail(ClubErrors.CLUB_INCOMPLETE);
    }
    return this.cloneWith({
      status: ClubStatus.PUBLISHED,
      publishedAt: now,
      memberCount: 1,
      furthestStep: ClubStep.REVIEW,
      updatedAt: now,
    });
  }

  discard(now: Date): Result<Club> {
    if (this.props.status !== ClubStatus.DRAFT) {
      return Result.fail(ClubErrors.CLUB_NOT_DRAFT);
    }
    return this.cloneWith({ deletedAt: now, updatedAt: now });
  }

  private furtherStep(candidate: ClubStep): ClubStep {
    const current = this.props.furthestStep;
    return CLUB_STEP_ORDER.indexOf(candidate) > CLUB_STEP_ORDER.indexOf(current) ? candidate : current;
  }

  private fieldsOf(changes: ClubStepChanges): Partial<ClubProps> {
    switch (changes.step) {
      case 'identity':
        return {
          name: typeof changes.name === 'string' ? changes.name.trim() : changes.name,
          description: text(changes.description),
          introVideoUrl: text(changes.introVideoUrl),
        };
      case 'audience':
        return {
          clubType: text(changes.clubType) as ClubType | null | undefined,
          genreIds: changes.genreIds,
          primaryLanguage: code(changes.primaryLanguage, (value) => value.toLowerCase()),
          countryCode: code(changes.countryCode, (value) => value.toUpperCase()),
          city: text(changes.city),
          audience: text(changes.audience),
          ageRange: changes.ageRange as AgeRange | undefined,
        };
      case 'meetings':
        return {
          format: text(changes.format) as ClubFormat | null | undefined,
          meetingCadence: text(changes.meetingCadence) as MeetingCadence | null | undefined,
          timeZone: text(changes.timeZone),
        };
      case 'access':
        return {
          visibility: text(changes.visibility) as ClubVisibility | null | undefined,
          joinPolicy: text(changes.joinPolicy) as JoinPolicy | null | undefined,
          memberLimit: changes.memberLimit,
          rules: text(changes.rules),
        };
      default:
        return {};
    }
  }
}
