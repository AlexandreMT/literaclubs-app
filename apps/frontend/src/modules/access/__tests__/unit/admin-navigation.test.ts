import { expect, test } from 'vitest';
import { ADMIN_NAVIGATION, visibleAdminSections } from '../../data/admin-navigation.constant';
import { firstAdminHref } from '../../data/admin-route-access.util';

test('only items the person can use are shown', () => {
  expect(visibleAdminSections([])).toEqual([]);
  expect(visibleAdminSections(['roles.manage']).flatMap((s) => s.items.map((i) => i.href))).toEqual(['/admin/roles']);
});

test('a section without any usable item is left out', () => {
  expect(visibleAdminSections(['metrics.view'])).toEqual([]);
});

test('the visible items keep their section and labels', () => {
  const [section] = visibleAdminSections(['roles.manage']);
  expect(section.labelKey).toBe('admin.navigation.sections.platform');
  expect(section.items[0].labelKey).toBe('admin.navigation.items.roles');
});

test('first admin href', () => {
  expect(firstAdminHref(['metrics.view'])).toBeNull();
  expect(firstAdminHref(['roles.manage'])).toBe('/admin/roles');
});

test('every admin route lives under /admin', () => {
  const hrefs = ADMIN_NAVIGATION.flatMap((section) => section.items.map((item) => item.href));
  expect(hrefs.every((href) => href.startsWith('/admin/'))).toBe(true);
});
