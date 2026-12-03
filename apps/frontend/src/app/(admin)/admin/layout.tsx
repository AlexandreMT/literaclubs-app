import type { ReactNode } from 'react';
import { AccessProvider, AdminPanelShell } from '@/modules/access';
import { requirePanelAccess } from '@/modules/access/data/require-permission';

// The permissions are read per request from the API, so the panel renders per request (blocking under Cache Components).
export const instant = false;

/**
 * The admin panel: 404 for someone without any platform permission, so the area stays hidden.
 * A failed read of the permissions is not caught here: it reaches the error page (plan decision 10).
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const permissions = await requirePanelAccess();

  return (
    <AccessProvider permissions={permissions}>
      <AdminPanelShell>{children}</AdminPanelShell>
    </AccessProvider>
  );
}
