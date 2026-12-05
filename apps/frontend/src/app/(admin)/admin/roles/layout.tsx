import type { ReactNode } from 'react';
import { adminArea } from '@/modules/access';
import { requirePermission } from '@/modules/access/data/require-permission';

// The permissions are read per request from the API, so the area renders per request (blocking under Cache Components).
export const instant = false;

/**
 * "Papéis e permissões": 404 without `roles.manage`, so the area stays hidden. A failed read of the
 * permissions is not caught: it reaches the error page (plan decision 10).
 */
export default async function RolesLayout({ children }: { children: ReactNode }) {
  await requirePermission(adminArea('roles').permission);

  return <div className="max-w-240">{children}</div>;
}
