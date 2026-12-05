import { adminArea, NewRoleDialog, RoleList, RolesPageHead } from '@/modules/access';
import { fetchRoles, fetchTeam } from '@/modules/access/data/access-api.client';
import { requirePermission } from '@/modules/access/data/require-permission';

// Read per request, behind the roles layout, which blocks on the permission check: navigations here are not instant.
export const instant = false;

/** Thrown when the API does not answer the roles or the team; `error.tsx` shows the load error with "Tentar de novo". */
class RolesUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The roles could not be read (status ${status})`);
    this.name = 'RolesUnavailableError';
  }
}

/** C1: the roles, split into system and team roles, with "Novo papel". */
export default async function RolesPage() {
  // Layout and page render in parallel: the page does not rely on the layout's check.
  await requirePermission(adminArea('roles').permission);
  const [roles, team] = await Promise.all([fetchRoles(), fetchTeam()]);
  if (!roles.ok) throw new RolesUnavailableError(roles.status);
  if (!team.ok) throw new RolesUnavailableError(team.status);

  return (
    <>
      <RolesPageHead
        current="roles"
        roleCount={roles.data.length}
        teamCount={team.data.length}
        action={<NewRoleDialog />}
      />
      <RoleList roles={roles.data} />
    </>
  );
}
