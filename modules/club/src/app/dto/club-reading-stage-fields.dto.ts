/** A stage as a person types it: pages, optional chapters, and the discussion as a club-zone date and `HH:mm`. */
export type ClubReadingStageFields = {
  pageFrom: number;
  pageTo: number;
  chapterFrom?: number | null;
  chapterTo?: number | null;
  /** `YYYY-MM-DD` in the club's time zone. */
  discussionDate: string;
  /** `HH:mm` (24 h) in the club's time zone. */
  discussionTime: string;
};
