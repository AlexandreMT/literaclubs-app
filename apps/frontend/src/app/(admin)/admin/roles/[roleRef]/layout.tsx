import { notFound } from 'next/navigation';
import { adminArea, RoleDraftProvider } from '@/modules/access';
import { fetchRole } from '@/modules/access/data/access-api.client';
import { requirePermission } from '@/modules/access/data/require-permission';

// The role is read per request from the API, behind the permission check: navigations here are not instant.
export const instant = false;

/** Thrown when the API does not answer the role for another reason than "not found"; `error.tsx` shows it. */
class RoleUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The role could not be read (status ${status})`);
    this.name = 'RoleUnavailableError';
  }
}

/**
 * A role's draft and its review share this layout: the draft lives in `RoleDraftProvider`, so it survives
 * going to the review and back. An unknown or deleted role answers 404.
 */
export default async function RoleLayout({ children, params }: LayoutProps<'/admin/roles/[roleRef]'>) {
  // Layouts render in parallel: this one does not rely on the roles layout's check.
  await requirePermission(adminArea('roles').permission);
  const { roleRef } = await params;
  const role = await fetchRole(roleRef);
  if (!role.ok && role.errors.includes('ROLE_NOT_FOUND')) notFound();
  if (!role.ok) throw new RoleUnavailableError(role.status);

  return (
    <RoleDraftProvider key={role.data.id} role={role.data}>
      {children}
    </RoleDraftProvider>
  );
}
