import type { ReactNode } from 'react';
import { useFormatter, useTranslations } from 'next-intl';
import { LinkTabs } from '@/shared/components/ui/link-tabs.component';

export type RolesPageTab = 'roles' | 'people' | 'club-moderators';

type RolesPageHeadProps = {
  /**
   * Left out by the area's loading and error states, shared by the tabs: the current path marks the tab then,
   * and "Papéis" under a role's own pages (`/admin/roles/[roleRef]`, its review).
   */
  current?: RolesPageTab;
  /** Left out while the counts are not known yet (loading and error states), which hides them. */
  roleCount?: number;
  teamCount?: number;
  action?: ReactNode;
};

const TAB_HREFS: Record<RolesPageTab, string> = {
  roles: '/admin/roles',
  people: '/admin/roles/people',
  'club-moderators': '/admin/roles/club-moderators',
};

/**
 * The head shared by the three tabs of "Papéis e permissões" (C1, P1 and M1 in the mockup): overline,
 * title, lead, an optional action and the tabs, with the role and team counts.
 */
export function RolesPageHead({ current, roleCount, teamCount, action }: RolesPageHeadProps) {
  const t = useTranslations('access.roles.head');

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="overline-label text-muted-foreground">{t('overline')}</p>
          <h1 className="mt-1 text-3xl">{t('title')}</h1>
          <p className="mt-2 max-w-152 text-sm text-muted-foreground">{t('lead')}</p>
        </div>
        {action}
      </div>
      <LinkTabs
        variant="inline"
        className="mt-6"
        ariaLabel={t('tabsLabel')}
        currentHref={current ? TAB_HREFS[current] : undefined}
        fallbackHref={TAB_HREFS.roles}
        items={[
          { href: TAB_HREFS.roles, label: <TabLabel label={t('tabs.roles')} count={roleCount} /> },
          { href: TAB_HREFS.people, label: <TabLabel label={t('tabs.people')} count={teamCount} /> },
          { href: TAB_HREFS['club-moderators'], label: t('tabs.clubModerators') },
        ]}
      />
    </>
  );
}

function TabLabel({ label, count }: { label: string; count?: number }) {
  const format = useFormatter();

  return (
    <>
      {label}
      {count === undefined ? null : <span className="text-xs text-muted-foreground">{format.number(count)}</span>}
    </>
  );
}
