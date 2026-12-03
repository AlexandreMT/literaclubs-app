import { Shield } from 'lucide-react';
import type { PlatformPermission } from '@literaclubs/shared';
import type { SidebarMenuItem, SidebarMenuSection } from '@/shared/components/ui/sidebar-menu.component';

export type AdminNavigationItem = SidebarMenuItem & { permission: PlatformPermission };
export type AdminNavigationSection = Omit<SidebarMenuSection, 'items'> & { items: AdminNavigationItem[] };

/**
 * The admin panel menu. Each item declares the permission it needs, and the menu shows only the
 * items the person holds (the pages check the same permission again on the server). Sections and
 * items join as their areas are built: Visão geral, Moderação and Catálogo come with their own tasks.
 */
export const ADMIN_NAVIGATION: AdminNavigationSection[] = [
  {
    id: 'platform',
    labelKey: 'admin.navigation.sections.platform',
    items: [
      {
        id: 'roles',
        labelKey: 'admin.navigation.items.roles',
        href: '/admin/roles',
        icon: Shield,
        match: 'prefix',
        permission: 'roles.manage',
      },
    ],
  },
];

/** The menu sections with only the items the permissions allow; a section left without items is dropped. */
export function visibleAdminSections(permissions: readonly PlatformPermission[]): SidebarMenuSection[] {
  return ADMIN_NAVIGATION.map(({ items, ...section }) => ({
    ...section,
    items: items.filter((item) => permissions.includes(item.permission)),
  })).filter((section) => section.items.length > 0);
}

/** Where `/admin` sends the person: the first menu item they can use, or null when there is none yet. */
export function firstAdminHref(permissions: readonly PlatformPermission[]): string | null {
  return visibleAdminSections(permissions)[0]?.items[0]?.href ?? null;
}
