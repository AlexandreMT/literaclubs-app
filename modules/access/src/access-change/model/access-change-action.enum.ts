export const ACCESS_CHANGE_ACTIONS = [
  'role.created',
  'role.updated',
  'role.deleted',
  'role.assigned',
  'role.unassigned',
  'club_moderator_default.updated',
  'catalog.synced',
] as const;
export type AccessChangeAction = (typeof ACCESS_CHANGE_ACTIONS)[number];

export const isAccessChangeAction = (value: unknown): value is AccessChangeAction =>
  ACCESS_CHANGE_ACTIONS.some((action) => action === value);
