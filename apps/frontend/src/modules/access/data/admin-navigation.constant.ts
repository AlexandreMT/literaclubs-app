import { Shield } from 'lucide-react';
import type { PlatformPermission } from '@literaclubs/shared';
import type { SidebarMenuItem, SidebarMenuSection } from '@/shared/components/ui/sidebar-menu.component';
import { adminArea } from './admin-route-access.util';

export type AdminNavigationItem = SidebarMenuItem & { permission: PlatformPermission };
export type AdminNavigationSection = Omit<SidebarMenuSection, 'items'> & { items: AdminNavigationItem[] };

/**
 * The admin panel menu. Each item is an area of `ADMIN_AREAS` (its href and permission), and the menu shows only the
 * items the person holds (the pages check the same permission again on the server). Sections and
 * items join as their areas are built: Visão geral, Moderação and Catálogo come with their own tasks.
 */
export const ADMIN_NAVIGATION: AdminNavigationSection[] = [
  {
    id: 'platform',
    labelKey: 'admin.navigation.sections.platform',
    items: [
      { ...adminArea('roles'), labelKey: 'admin.navigation.items.roles', icon: Shield, match: 'prefix' },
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
