import type { ScheduleViolation } from '../../club-reading';

/** A broken schedule rule is an outcome, not an error: the caller answers its code with the details. */
export type ScheduleRejection = { outcome: 'rejected'; violation: ScheduleViolation };

export type StartClubReadingOutput = { outcome: 'started'; slug: string } | ScheduleRejection;

export type SaveClubReadingStageOutput = { outcome: 'saved'; stageId: string } | ScheduleRejection;

export type ChangeClubReadingBookOutput = { outcome: 'changed' } | ScheduleRejection;

/** `orphanedMediaIds` names the files whose removal failed after the save, left for a later cleanup. */
export type ClubReadingFilesRemovedOutput = { orphanedMediaIds: string[] };

/** `orphanedMediaId` names the file whose removal failed after the save, left for a later cleanup. */
export type RemoveClubReadingMaterialOutput = { orphanedMediaId: string | null };

export type ClubReadingMaterialDownloadOutput =
  { outcome: 'ready'; url: string } | { outcome: 'not_yet_available'; availableOn: string };

/** Who is looking at a club's readings and what they may do there. */
export type ClubReadingViewer = {
  clubId: string;
  clubSlug: string;
  timeZone: string;
  meetingCadence: string | null;
  isActiveMember: boolean;
  canManage: boolean;
};
