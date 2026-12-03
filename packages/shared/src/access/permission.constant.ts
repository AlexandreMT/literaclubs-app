export const PERMISSION_SCOPES = ['platform', 'club'] as const;
export type PermissionScope = (typeof PERMISSION_SCOPES)[number];

export const PERMISSION_FLAGS = ['sensitive', 'critical'] as const;
export type PermissionFlag = (typeof PERMISSION_FLAGS)[number];

export const CLUB_PERMISSION_CATEGORIES = ['delegable', 'owner_only'] as const;
export type ClubPermissionCategory = (typeof CLUB_PERMISSION_CATEGORIES)[number];

export const PERMISSION_AREAS = [
  'moderation',
  'accounts_privacy',
  'catalog',
  'legal_docs',
  'administration',
  'club',
] as const;
export type PermissionArea = (typeof PERMISSION_AREAS)[number];

export type PermissionDefinition = {
  key: string;
  scope: PermissionScope;
  area: PermissionArea;
  flag: PermissionFlag | null;
  category: ClubPermissionCategory | null;
  moderatorDefault: boolean | null;
};

/** Every permission, in screen order: platform first, then club. */
export const PERMISSION_CATALOG = [
  { key: 'reports.review', scope: 'platform', area: 'moderation', flag: null, category: null, moderatorDefault: null },
  { key: 'content.hide', scope: 'platform', area: 'moderation', flag: null, category: null, moderatorDefault: null },
  { key: 'account.warn', scope: 'platform', area: 'moderation', flag: null, category: null, moderatorDefault: null },
  { key: 'account.suspend', scope: 'platform', area: 'moderation', flag: null, category: null, moderatorDefault: null },
  { key: 'account.ban', scope: 'platform', area: 'moderation', flag: null, category: null, moderatorDefault: null },
  { key: 'club.suspend', scope: 'platform', area: 'moderation', flag: null, category: null, moderatorDefault: null },
  { key: 'links.manage', scope: 'platform', area: 'moderation', flag: null, category: null, moderatorDefault: null },
  {
    key: 'account.view_personal',
    scope: 'platform',
    area: 'accounts_privacy',
    flag: 'sensitive',
    category: null,
    moderatorDefault: null,
  },
  {
    key: 'data_requests.handle',
    scope: 'platform',
    area: 'accounts_privacy',
    flag: 'sensitive',
    category: null,
    moderatorDefault: null,
  },
  { key: 'catalog.review', scope: 'platform', area: 'catalog', flag: null, category: null, moderatorDefault: null },
  { key: 'catalog.edit', scope: 'platform', area: 'catalog', flag: null, category: null, moderatorDefault: null },
  { key: 'genres.manage', scope: 'platform', area: 'catalog', flag: null, category: null, moderatorDefault: null },
  {
    key: 'legal_docs.publish',
    scope: 'platform',
    area: 'legal_docs',
    flag: null,
    category: null,
    moderatorDefault: null,
  },
  {
    key: 'metrics.view',
    scope: 'platform',
    area: 'administration',
    flag: null,
    category: null,
    moderatorDefault: null,
  },
  {
    key: 'audit.view',
    scope: 'platform',
    area: 'administration',
    flag: 'sensitive',
    category: null,
    moderatorDefault: null,
  },
  {
    key: 'roles.manage',
    scope: 'platform',
    area: 'administration',
    flag: 'critical',
    category: null,
    moderatorDefault: null,
  },
  {
    key: 'club.members.approve',
    scope: 'club',
    area: 'club',
    flag: null,
    category: 'delegable',
    moderatorDefault: true,
  },
  {
    key: 'club.members.invite',
    scope: 'club',
    area: 'club',
    flag: null,
    category: 'delegable',
    moderatorDefault: true,
  },
  {
    key: 'club.content.moderate',
    scope: 'club',
    area: 'club',
    flag: null,
    category: 'delegable',
    moderatorDefault: true,
  },
  {
    key: 'club.meetings.manage',
    scope: 'club',
    area: 'club',
    flag: null,
    category: 'delegable',
    moderatorDefault: true,
  },
  {
    key: 'club.readings.manage',
    scope: 'club',
    area: 'club',
    flag: null,
    category: 'delegable',
    moderatorDefault: true,
  },
  {
    key: 'club.announcements.post',
    scope: 'club',
    area: 'club',
    flag: null,
    category: 'delegable',
    moderatorDefault: true,
  },
  {
    key: 'club.members.remove',
    scope: 'club',
    area: 'club',
    flag: null,
    category: 'delegable',
    moderatorDefault: false,
  },
  {
    key: 'club.settings.edit',
    scope: 'club',
    area: 'club',
    flag: null,
    category: 'delegable',
    moderatorDefault: false,
  },
  {
    key: 'club.moderators.manage',
    scope: 'club',
    area: 'club',
    flag: null,
    category: 'owner_only',
    moderatorDefault: null,
  },
  { key: 'club.transfer', scope: 'club', area: 'club', flag: null, category: 'owner_only', moderatorDefault: null },
  { key: 'club.delete', scope: 'club', area: 'club', flag: null, category: 'owner_only', moderatorDefault: null },
] as const satisfies readonly PermissionDefinition[];

type CatalogEntry = (typeof PERMISSION_CATALOG)[number];

export type PlatformPermission = Extract<CatalogEntry, { scope: 'platform' }>['key'];
export type ClubPermission = Extract<CatalogEntry, { scope: 'club' }>['key'];
export type Permission = PlatformPermission | ClubPermission;

export const PLATFORM_PERMISSIONS: readonly PlatformPermission[] = PERMISSION_CATALOG.filter(
  (entry): entry is Extract<CatalogEntry, { scope: 'platform' }> => entry.scope === 'platform',
).map((entry) => entry.key);

export const CLUB_PERMISSIONS: readonly ClubPermission[] = PERMISSION_CATALOG.filter(
  (entry): entry is Extract<CatalogEntry, { scope: 'club' }> => entry.scope === 'club',
).map((entry) => entry.key);
