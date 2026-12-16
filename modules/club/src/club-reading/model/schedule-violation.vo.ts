/**
 * A broken schedule rule: a stable `CLUB_READING_*` code and the parameters its message needs. `stage` is the
 * position of the stage being checked; a `neighborStage` of `null` means the reading start.
 */
export type ScheduleViolation = {
  code: string;
  details: Record<string, string | number | null>;
};
