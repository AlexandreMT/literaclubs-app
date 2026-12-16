import type { ClubReadingState } from '../../club-reading';
import type { ClubReadingBookDTO } from './club-reading-view.dto';

/** A live reading in the club's list: its book and the stage it stands at. */
export type ClubReadingSummaryDTO = {
  slug: string;
  state: ClubReadingState;
  book: ClubReadingBookDTO;
  stageCount: number;
  /** The current stage; stage 1 while scheduled, the last stage while awaiting conclusion. */
  currentStage: {
    position: number;
    pageFrom: number;
    pageTo: number;
    chapterFrom: number | null;
    chapterTo: number | null;
  };
  nextDiscussionAt: string | null;
  startsOn: string;
};

/** The club's live readings, soonest discussion first. */
export type CurrentClubReadingsDTO = { canManage: boolean; readings: ClubReadingSummaryDTO[] };
