import type { EmbeddedVideoViewDTO } from '@literaclubs/shared';
import type { ClubReadingStageStatus, ClubReadingState } from '../../club-reading';

/** The book a reading is about: the chosen edition's cover, else the work's default edition's. */
export type ClubReadingBookDTO = {
  workId: string;
  editionId: string | null;
  title: string;
  authors: string[];
  coverUrl: string | null;
  totalPages: number | null;
};

export type ClubReadingMaterialViewDTO = {
  id: string;
  kind: 'file' | 'link' | 'video';
  title: string;
  description: string | null;
  url: string | null;
  /** Type and size of a file; `null` for a link, video, or a file no longer stored. */
  file: { mimeType: string; byteSize: number } | null;
  videoRole: 'support' | 'live' | 'recording' | null;
  video: EmbeddedVideoViewDTO | null;
  /** `name` is `null` when the account is no longer in the directory. */
  addedBy: { id: string; name: string | null };
  /** Club-zone day a stage material opens to members; set only while its stage has not started (managers only). */
  availableOn: string | null;
  createdAt: string;
};

export type ClubReadingStageViewDTO = {
  id: string;
  position: number;
  pageFrom: number;
  pageTo: number;
  chapterFrom: number | null;
  chapterTo: number | null;
  discussionAt: string;
  /** The discussion's club-zone day (`YYYY-MM-DD`) and time (`HH:mm`). */
  discussionLocal: { date: string; time: string };
  startsOn: string;
  commentsOpenOn: string;
  status: ClubReadingStageStatus;
  /** How many materials the viewer sees in this stage. */
  materialCount: number;
  /** `null` for anyone but an active member; `[]` for a member while the stage has not started. */
  materials: ClubReadingMaterialViewDTO[] | null;
};

/** A reading as its page shows it to the viewer, with stage materials hidden until their stage starts. */
export type ClubReadingViewDTO = {
  id: string;
  slug: string;
  clubSlug: string;
  state: ClubReadingState;
  book: ClubReadingBookDTO;
  startsOn: string;
  /** The last discussion's club-zone day. */
  endsOn: string;
  concludedAt: string | null;
  timeZone: string;
  meetingCadence: string | null;
  currentStagePosition: number | null;
  nextDiscussionAt: string | null;
  stages: ClubReadingStageViewDTO[];
  /** `null` for anyone but an active member. */
  wholeReadingMaterials: ClubReadingMaterialViewDTO[] | null;
  canManage: boolean;
  canChangeBook: boolean;
  canRemove: boolean;
  /** The reading's version (ISO instant); schedule and book edits send it back as `expectedUpdatedAt`. */
  updatedAt: string;
};
