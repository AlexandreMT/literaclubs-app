import type { ClubPermission } from '@literaclubs/shared';

/** The club moderator defaults as the screen shows them: each delegable permission with its switch, then the locked ones. */
export type ClubModeratorDefaultsDTO = {
  delegable: { permission: ClubPermission; enabled: boolean }[];
  ownerOnly: ClubPermission[];
};
