import { redirect } from 'next/navigation';
import { AdminPanelEmptyState, firstAdminHref } from '@/modules/access';
import { requirePanelAccess } from '@/modules/access/data/require-permission';

/**
 * `/admin` sends the person to the first menu item they can use. With none yet it shows the empty state; every
 * other admin route renders its own content, so one the person cannot use answers 404.
 */
export default async function AdminPage() {
  const href = firstAdminHref(await requirePanelAccess());
  if (href) redirect(href);
  return <AdminPanelEmptyState />;
}
