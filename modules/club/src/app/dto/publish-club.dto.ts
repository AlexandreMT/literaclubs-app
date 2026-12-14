import type { ClubRequiredField } from '../../club';

/** An incomplete draft is an outcome, not an error: the caller turns it into `CLUB_INCOMPLETE` with the fields. */
export type PublishClubOutput =
  { outcome: 'published'; slug: string } | { outcome: 'incomplete'; missingFields: ClubRequiredField[] };
