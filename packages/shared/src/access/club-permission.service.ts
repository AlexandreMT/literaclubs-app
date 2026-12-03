import type { ClubRole } from './club-role.enum';
import { isClubPermission, permissionDefinitionOf, sortByCatalog } from './permission-catalog.service';
import { CLUB_PERMISSIONS, type ClubPermission } from './permission.constant';

/** What a club role can do: the owner everything, a moderator only the delegable grants, a member nothing. */
export function clubPermissionsOf(role: ClubRole, moderatorGrants: readonly ClubPermission[]): ClubPermission[] {
  if (role === 'owner') return [...CLUB_PERMISSIONS];
  if (role === 'member') return [];
  return sortByCatalog(
    moderatorGrants.filter((key) => isClubPermission(key) && permissionDefinitionOf(key).category === 'delegable'),
  );
}
