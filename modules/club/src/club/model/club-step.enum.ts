export enum ClubStep {
  IDENTITY = 'identity',
  AUDIENCE = 'audience',
  MEETINGS = 'meetings',
  ACCESS = 'access',
  REVIEW = 'review',
}

export const CLUB_STEP_ORDER: readonly ClubStep[] = [
  ClubStep.IDENTITY,
  ClubStep.AUDIENCE,
  ClubStep.MEETINGS,
  ClubStep.ACCESS,
  ClubStep.REVIEW,
];

/** The step after `step`; the last step (`review`) is its own next. */
export function nextClubStep(step: ClubStep): ClubStep {
  const index = CLUB_STEP_ORDER.indexOf(step);
  return CLUB_STEP_ORDER[Math.min(index + 1, CLUB_STEP_ORDER.length - 1)] ?? ClubStep.REVIEW;
}
