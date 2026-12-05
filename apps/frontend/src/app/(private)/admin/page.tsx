import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { adminArea, AdminPanelEmptyState, firstAdminHref } from '@/modules/access';
import { requirePanelAccess } from '@/modules/access/data/require-permission';
import { Card } from '@/shared/components/ui/card';

// The permissions are read per request from the API, so `/admin` renders per request (blocking under Cache Components).
export const instant = false;

/**
 * `/admin` renders the Dashboard for accounts with `metrics.view`. Without `metrics.view`, it redirects to the
 * first usable admin area (e.g. `/admin/roles`), or shows the empty state when no area is built yet.
 */
export default async function AdminPage() {
  const permissions = await requirePanelAccess();

  if (permissions.includes(adminArea('dashboard').permission)) {
    const t = await getTranslations();
    const metrics = [t('dashboard.metrics.a'), t('dashboard.metrics.b'), t('dashboard.metrics.c')];

    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl">{t('dashboard.title')}</h1>
          <p className="text-muted-foreground">{t('dashboard.description')}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {metrics.map((title) => (
            <Card key={title} className="p-6">
              <p className="text-sm text-muted-foreground">{title}</p>
              <p className="mt-2 font-display text-3xl font-semibold">—</p>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const href = firstAdminHref(permissions);
  if (href) redirect(href);
  return <AdminPanelEmptyState />;
}
