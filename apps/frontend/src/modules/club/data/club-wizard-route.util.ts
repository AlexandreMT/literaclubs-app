import type { ClubStep } from '@literaclubs/club';
import { NEW_CLUB_ROUTE } from '@/shared/routes.constant';

// Mirrors `CLUB_STEP_ORDER` of `@literaclubs/club` so client components need no runtime domain import.
export const CLUB_WIZARD_STEPS = [
  'identity',
  'audience',
  'meetings',
  'access',
  'review',
] as const satisfies readonly `${ClubStep}`[];

/** `/clubs/new?step=<step>`, with `&from=review` when a step is edited from the review. */
export function clubWizardStepRoute(step: `${ClubStep}`, options: { fromReview?: boolean } = {}): string {
  return `${NEW_CLUB_ROUTE}?step=${step}${options.fromReview ? '&from=review' : ''}`;
}

/** The position of a step in the wizard, or 0 for an unknown value. */
export function stepIndexOf(step: string): number {
  return Math.max(
    CLUB_WIZARD_STEPS.findIndex((known) => known === step),
    0,
  );
}

/** The step after `step`; the review is the last. */
export function nextStepOf(step: `${ClubStep}`): `${ClubStep}` {
  return CLUB_WIZARD_STEPS[Math.min(stepIndexOf(step) + 1, CLUB_WIZARD_STEPS.length - 1)] ?? 'review';
}

/** The step before `step`, or `null` on the first. */
export function previousStepOf(step: `${ClubStep}`): `${ClubStep}` | null {
  const index = stepIndexOf(step);
  return index === 0 ? null : (CLUB_WIZARD_STEPS[index - 1] ?? null);
}

/** `/clubs/new?step=done&slug=<slug>`: the confirmation after publishing, read by slug so a reload still works. */
export function clubPublishedRoute(slug: string): string {
  return `${NEW_CLUB_ROUTE}?step=done&slug=${encodeURIComponent(slug)}`;
}

/** The wizard step where each field required to publish is filled (the API names them in `CLUB_INCOMPLETE`). */
const STEP_OF_REQUIRED_FIELD: Readonly<Record<string, `${ClubStep}`>> = {
  slug: 'identity',
  name: 'identity',
  description: 'identity',
  clubType: 'audience',
  primaryLanguage: 'audience',
  countryCode: 'audience',
  format: 'meetings',
  meetingCadence: 'meetings',
  timeZone: 'meetings',
  visibility: 'access',
  joinPolicy: 'access',
  rules: 'access',
};

/** The step that owns a required field, or `null` for a name this screen does not know. */
export function stepOfRequiredField(field: string): `${ClubStep}` | null {
  return STEP_OF_REQUIRED_FIELD[field] ?? null;
}
