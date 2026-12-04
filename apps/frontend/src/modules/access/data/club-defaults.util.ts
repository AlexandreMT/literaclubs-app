import type { ClubModeratorDefaultsDTO } from '@literaclubs/access';
import { isClubPermission, type ClubPermission } from '@literaclubs/shared';

// The club moderator defaults screen (M1) keeps the switches the person touched as a partial map over
// the saved defaults; these helpers say what that map changes and what goes to the API.

/** The switches touched on the screen; a key left out keeps its saved value. */
export type ClubDefaultsDraft = Partial<Record<ClubPermission, boolean>>;

/** The delegable permissions whose switch differs from the saved defaults, in screen order. */
export function changedDefaults(original: ClubModeratorDefaultsDTO, draft: ClubDefaultsDraft): ClubPermission[] {
  return original.delegable
    .filter(({ permission, enabled }) => draft[permission] !== undefined && draft[permission] !== enabled)
    .map(({ permission }) => permission);
}

/** The body's `enabled` map: only the changed switches, with their new value. */
export function enabledChangesOf(original: ClubModeratorDefaultsDTO, draft: ClubDefaultsDraft): ClubDefaultsDraft {
  const changes: ClubDefaultsDraft = {};
  for (const permission of changedDefaults(original, draft)) changes[permission] = draft[permission];
  return changes;
}

/** The defaults without the keys this build's catalog does not know (a newer API), so no name lookup fails. */
export function knownDefaults(defaults: ClubModeratorDefaultsDTO): ClubModeratorDefaultsDTO {
  return {
    delegable: defaults.delegable.filter(
      ({ permission, enabled }) => isClubPermission(permission) && typeof enabled === 'boolean',
    ),
    ownerOnly: defaults.ownerOnly.filter(isClubPermission),
  };
}
