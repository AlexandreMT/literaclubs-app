/** `orphanedMediaId` names a replaced cover whose removal failed, left for a later cleanup. */
export type SetClubCoverOutput = { coverMediaId: string; coverUrl: string; orphanedMediaId: string | null };

export type RemoveClubCoverOutput = { orphanedMediaId: string | null };
