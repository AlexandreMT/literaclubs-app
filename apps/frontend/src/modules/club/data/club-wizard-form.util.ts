import type { ClubStep, ClubViewDTO } from '@literaclubs/club';
import type { UseFormReturn } from 'react-hook-form';
import { v } from '@/shared/components/form/validator';
import { clubAccessSchema } from './club-access.schema';
import { clubAudienceSchema } from './club-audience.schema';
import { clubIdentitySchema } from './club-identity.schema';
import { clubMeetingsSchema } from './club-meetings.schema';

/** The four steps that are forms; the review is a screen of its own. */
export type ClubFormStep = Exclude<`${ClubStep}`, 'review'>;

export type ChosenGenre = { id: string; name: string };

/** Every field of the wizard as the inputs hold it: texts as typed, the member limit as text. */
export type ClubWizardValues = {
  name: string;
  description: string;
  introVideoUrl: string;
  clubType: string;
  genres: ChosenGenre[];
  primaryLanguage: string;
  countryCode: string;
  city: string;
  audience: string;
  ageRange: string;
  format: string;
  meetingCadence: string;
  timeZone: string;
  visibility: string;
  joinPolicy: string;
  memberLimit: string;
  rules: string;
};

export type ClubWizardField = keyof ClubWizardValues;

/** What a new club starts from; `timeZoneDetected` says the browser reported `timeZone` (not the app's fallback). */
export type ClubWizardDefaults = {
  timeZone: string;
  timeZoneDetected: boolean;
  primaryLanguage: string;
  countryCode: string;
};

/** A step's fields in screen order: the first one with an error takes the focus. */
export const CLUB_STEP_FIELDS: Record<ClubFormStep, readonly ClubWizardField[]> = {
  identity: ['name', 'description', 'introVideoUrl'],
  audience: ['clubType', 'genres', 'primaryLanguage', 'countryCode', 'city', 'audience', 'ageRange'],
  meetings: ['format', 'meetingCadence', 'timeZone'],
  access: ['visibility', 'joinPolicy', 'memberLimit', 'rules'],
};

const STEP_SCHEMAS = {
  identity: clubIdentitySchema,
  audience: clubAudienceSchema,
  meetings: clubMeetingsSchema,
  access: clubAccessSchema,
} as const;

const DEFAULT_AGE_RANGE = 'all';

/** The form values of a draft (or of a new club), with the browser's defaults where the draft has nothing yet. */
export function valuesOfDraft(draft: ClubViewDTO | null, defaults: ClubWizardDefaults): ClubWizardValues {
  return {
    name: draft?.name ?? '',
    description: draft?.description ?? '',
    introVideoUrl: draft?.introVideoUrl ?? '',
    clubType: draft?.clubType ?? '',
    genres: draft?.genres.map(({ id, name }) => ({ id, name })) ?? [],
    primaryLanguage: draft?.primaryLanguage ?? defaults.primaryLanguage,
    countryCode: draft?.countryCode ?? defaults.countryCode,
    city: draft?.city ?? '',
    audience: draft?.audience ?? '',
    ageRange: draft?.ageRange ?? DEFAULT_AGE_RANGE,
    format: draft?.format ?? '',
    meetingCadence: draft?.meetingCadence ?? '',
    timeZone: draft?.timeZone ?? defaults.timeZone,
    visibility: draft?.visibility ?? '',
    joinPolicy: draft?.joinPolicy ?? '',
    memberLimit: draft?.memberLimit === null || draft?.memberLimit === undefined ? '' : String(draft.memberLimit),
    rules: draft?.rules ?? '',
  };
}

/**
 * The save body of a step: the name only when it is not blank, empty optional texts as `null` (which clears them),
 * genres as ids in the chosen order and the member limit as a number.
 */
export function stepBodyOf(step: ClubFormStep, values: ClubWizardValues): Record<string, unknown> {
  switch (step) {
    case 'identity':
      return {
        ...(values.name.trim() !== '' ? { name: values.name.trim() } : {}),
        description: textOrNull(values.description),
        introVideoUrl: textOrNull(values.introVideoUrl),
      };
    case 'audience':
      return {
        clubType: textOrNull(values.clubType),
        genreIds: values.genres.map((genre) => genre.id),
        primaryLanguage: textOrNull(values.primaryLanguage),
        countryCode: textOrNull(values.countryCode),
        city: textOrNull(values.city),
        audience: textOrNull(values.audience),
        ageRange: values.ageRange,
      };
    case 'meetings':
      return {
        format: textOrNull(values.format),
        meetingCadence: textOrNull(values.meetingCadence),
        timeZone: textOrNull(values.timeZone),
      };
    case 'access':
      return {
        visibility: textOrNull(values.visibility),
        joinPolicy: textOrNull(values.joinPolicy),
        memberLimit: memberLimitOf(values.memberLimit),
        rules: textOrNull(values.rules),
      };
  }
}

export type StepFieldError = { field: ClubWizardField; required: boolean; message: string };

/** Checks a step against its schema; the errors come in screen order. */
export async function validateStep(step: ClubFormStep, values: ClubWizardValues): Promise<StepFieldError[]> {
  const body = stepBodyOf(step, values);
  const input = { ...body, ...(step === 'access' && body.memberLimit === null ? { memberLimit: undefined } : {}) };
  const resolve = v.resolver(STEP_SCHEMAS[step] as Parameters<typeof v.resolver>[0]);
  const result = (await resolve(input as never, undefined, { shouldUseNativeValidation: false, fields: {} })) as {
    errors: Record<string, { type?: string; message?: string } | undefined>;
  };
  return CLUB_STEP_FIELDS[step].flatMap((field) => {
    const error = result.errors[field === 'genres' ? 'genreIds' : field];
    return error ? [{ field, required: error.type === 'required', message: error.message ?? '' }] : [];
  });
}

/** The body keeps only what passed: a field with an error is left out, so the saved value stays as it was. */
export function withoutInvalid(body: Record<string, unknown>, errors: StepFieldError[]): Record<string, unknown> {
  const invalid = new Set<string>(errors.map((error) => (error.field === 'genres' ? 'genreIds' : error.field)));
  return Object.fromEntries(Object.entries(body).filter(([key]) => !invalid.has(key)));
}

/** Plain digits, or digits grouped by thousands with a dot, comma, or space ("10.000", "10,000", "1 000"). */
const MEMBER_LIMIT_TEXT = /^(?:\d+|\d{1,3}(?:[.,\s\u00a0\u202f]\d{3})+)$/;

/** The member limit as typed: `null` when blank, `NaN` (refused by `MemberLimit`) when it is not a whole number. */
function memberLimitOf(typed: string): number | null {
  const trimmed = typed.trim();
  if (trimmed === '') return null;
  if (!MEMBER_LIMIT_TEXT.test(trimmed)) return Number.NaN;
  return Number(trimmed.replace(/\D/g, ''));
}

function textOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/** What every step's fields get from the wizard: the one form and a unique id per field (`useId`). */
export type ClubStepFieldsProps = {
  form: UseFormReturn<ClubWizardValues>;
  idOf: (field: ClubWizardField) => string;
};
