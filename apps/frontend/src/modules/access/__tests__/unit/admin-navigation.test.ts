import { expect, test } from 'vitest';
import { ADMIN_NAVIGATION, visibleAdminSections } from '../../data/admin-navigation.constant';
import { isAdminPath } from '../../data/admin-route-access.util';

test('only items the person can use are shown', () => {
  expect(visibleAdminSections([])).toEqual([]);
  expect(visibleAdminSections(['metrics.view']).flatMap((s) => s.items.map((i) => i.href))).toEqual(['/admin']);
  expect(visibleAdminSections(['roles.manage']).flatMap((s) => s.items.map((i) => i.href))).toEqual(['/admin/roles']);
  expect(visibleAdminSections(['metrics.view', 'roles.manage']).flatMap((s) => s.items.map((i) => i.href))).toEqual([
    '/admin',
    '/admin/roles',
  ]);
});

test('a section without any usable item is left out', () => {
  expect(visibleAdminSections(['reports.review'])).toEqual([]);
});

test('Visão geral has no section heading and uses exact matching', () => {
  const [section] = visibleAdminSections(['metrics.view']);
  expect(section.id).toBe('overview');
  expect(section.labelKey).toBeUndefined();
  expect(section.items[0].labelKey).toBe('admin.navigation.items.dashboard');
  expect(section.items[0].match).toBe('exact');
});

test('Plataforma keeps its section heading and uses prefix matching', () => {
  const [section] = visibleAdminSections(['roles.manage']);
  expect(section.id).toBe('platform');
  expect(section.labelKey).toBe('admin.navigation.sections.platform');
  expect(section.items[0].labelKey).toBe('admin.navigation.items.roles');
  expect(section.items[0].match).toBe('prefix');
});

test('every admin route lives in the /admin tree', () => {
  const hrefs = ADMIN_NAVIGATION.flatMap((section) => section.items.map((item) => item.href));
  expect(hrefs.every(isAdminPath)).toBe(true);
});
