/** A live club reading as stored: stages by position, materials by `createdAt`, instants as ISO strings. */
export type ClubReadingRecordDTO = {
  id: string;
  clubId: string;
  slug: string;
  workId: string;
  editionId: string | null;
  totalPages: number | null;
  /** Club-zone calendar day (`YYYY-MM-DD`). */
  startsOn: string;
  concludedAt: string | null;
  createdBy: string;
  updatedAt: string;
  stages: ClubReadingStageRecordDTO[];
  materials: ClubReadingMaterialRecordDTO[];
};

export type ClubReadingStageRecordDTO = {
  id: string;
  position: number;
  pageFrom: number;
  pageTo: number;
  chapterFrom: number | null;
  chapterTo: number | null;
  discussionAt: string;
};

export type ClubReadingMaterialRecordDTO = {
  id: string;
  /** `null` for a material of the whole reading. */
  stageId: string | null;
  kind: string;
  title: string;
  description: string | null;
  url: string | null;
  mediaId: string | null;
  videoRole: string | null;
  addedBy: string;
  createdAt: string;
};
