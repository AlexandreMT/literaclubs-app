import { redirect } from 'next/navigation';
import { firstAdminHref } from '@/modules/access';
import { requirePanelAccess } from '@/modules/access/data/require-permission';

/**
 * `/admin` sends the person to the first menu item they can use. With none yet it renders nothing:
 * the panel shell already shows the empty state in place of the content.
 */
export default async function AdminPage(): Promise<null> {
  const href = firstAdminHref(await requirePanelAccess());
  if (href) redirect(href);
  return null;
}
