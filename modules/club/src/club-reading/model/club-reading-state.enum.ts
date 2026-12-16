/** What a reading shows: computed from the club-zone calendar; only the conclusion is stored. */
export enum ClubReadingState {
  Scheduled = 'scheduled',
  InProgress = 'in_progress',
  AwaitingConclusion = 'awaiting_conclusion',
  Concluded = 'concluded',
}
