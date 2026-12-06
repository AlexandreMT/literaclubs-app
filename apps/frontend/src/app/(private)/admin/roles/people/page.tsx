import { adminArea, AssignRoleDialog, RolesPageHead, TeamList } from '@/modules/access';
import { fetchRoles, fetchTeam } from '@/modules/access/data/access-api.client';
import { requirePermission } from '@/modules/access/data/require-permission';
import { getSessionUser } from '@/modules/account/data/session';

// Read per request, behind the roles layout, which blocks on the permission check: navigations here are not instant.
export const instant = false;

/** Thrown when the API does not answer the team or the roles; `error.tsx` shows the load error with "Tentar de novo". */
class TeamUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The team could not be read (status ${status})`);
    this.name = 'TeamUnavailableError';
  }
}

/** P1: the people on the team, narrowed by `?search=`, with "Atribuir papel" (P2). */
export default async function TeamPage({ searchParams }: PageProps<'/admin/roles/people'>) {
  // Layout and page render in parallel: the page does not rely on the layout's check.
  await requirePermission(adminArea('roles').permission);
  const { search } = await searchParams;
  const term = typeof search === 'string' ? search.trim() : '';
  // The tab counts the whole team; the list shows only who matches the search.
  const [roles, team, found, user] = await Promise.all([
    fetchRoles(),
    fetchTeam(),
    term ? fetchTeam(term) : null,
    getSessionUser(),
  ]);
  if (!roles.ok) throw new TeamUnavailableError(roles.status);
  if (!team.ok) throw new TeamUnavailableError(team.status);
  if (found && !found.ok) throw new TeamUnavailableError(found.status);

  return (
    <>
      <RolesPageHead
        current="people"
        roleCount={roles.data.length}
        teamCount={team.data.length}
        action={<AssignRoleDialog roles={roles.data} />}
      />
      <TeamList
        team={found ? found.data : team.data}
        roles={roles.data}
        search={term}
        currentAccountId={user?.id ?? null}
      />
    </>
  );
}
