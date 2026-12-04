import type { ClubModeratorDefaultsDTO } from '@literaclubs/access';
import type { ClubPermission } from '@literaclubs/shared';

/** The seed defaults (spec table and M1): six delegable on, two off, three only for the owner. */
export const savedDefaults: ClubModeratorDefaultsDTO = {
  delegable: [
    { permission: 'club.members.approve', enabled: true },
    { permission: 'club.members.invite', enabled: true },
    { permission: 'club.content.moderate', enabled: true },
    { permission: 'club.meetings.manage', enabled: true },
    { permission: 'club.readings.manage', enabled: true },
    { permission: 'club.announcements.post', enabled: true },
    { permission: 'club.members.remove', enabled: false },
    { permission: 'club.settings.edit', enabled: false },
  ],
  ownerOnly: ['club.moderators.manage', 'club.transfer', 'club.delete'],
};

/** A key a newer API may send that this build's catalog does not know. */
export const UNKNOWN_CLUB_PERMISSION = 'club.polls.create' as unknown as ClubPermission;

/** The defaults as a switch map, like the form's draft when every switch was touched. */
export function asMap(defaults: ClubModeratorDefaultsDTO): Partial<Record<ClubPermission, boolean>> {
  const map: Partial<Record<ClubPermission, boolean>> = {};
  for (const { permission, enabled } of defaults.delegable) map[permission] = enabled;
  return map;
}
