import { adminArea, ClubModeratorDefaultsForm, RolesPageHead } from '@/modules/access';
import { fetchClubModeratorDefaults, fetchRoles, fetchTeam } from '@/modules/access/data/access-api.client';
import { requirePermission } from '@/modules/access/data/require-permission';

// Read per request, behind the roles layout, which blocks on the permission check: navigations here are not instant.
export const instant = false;

/** Thrown when the API does not answer the defaults or the tab counts; `error.tsx` shows the load error with "Tentar de novo". */
class ClubDefaultsUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The club moderator defaults could not be read (status ${status})`);
    this.name = 'ClubDefaultsUnavailableError';
  }
}

/** M1: what a newly appointed club moderator starts with, saved as the default for future appointments. */
export default async function ClubModeratorsPage() {
  // Layout and page render in parallel: the page does not rely on the layout's check.
  await requirePermission(adminArea('roles').permission);
  const [roles, team, defaults] = await Promise.all([fetchRoles(), fetchTeam(), fetchClubModeratorDefaults()]);
  if (!roles.ok) throw new ClubDefaultsUnavailableError(roles.status);
  if (!team.ok) throw new ClubDefaultsUnavailableError(team.status);
  if (!defaults.ok) throw new ClubDefaultsUnavailableError(defaults.status);

  return (
    <>
      <RolesPageHead current="club-moderators" roleCount={roles.data.length} teamCount={team.data.length} />
      <ClubModeratorDefaultsForm defaults={defaults.data} />
    </>
  );
}
