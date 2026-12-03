export const CLUB_ROLES = ['owner', 'moderator', 'member'] as const;
export type ClubRole = (typeof CLUB_ROLES)[number];
