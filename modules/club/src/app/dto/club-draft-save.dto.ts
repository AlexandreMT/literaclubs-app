import type { ClubViewDTO } from './club-view.dto';

/** The address the name asked for was taken or reserved; `suggestion` is a free one. */
export type SlugConflictDTO = { slug: string; suggestion: string };

/** A saved draft; a slug conflict never refuses the save. */
export type ClubDraftSaveDTO = { draft: ClubViewDTO; slugConflict: SlugConflictDTO | null };
