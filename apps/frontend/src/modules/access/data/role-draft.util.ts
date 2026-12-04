import type { RoleChangePreviewDTO, RoleDetailDTO, RoleRefDTO } from '@literaclubs/access';
import { PLATFORM_PERMISSIONS, type PlatformPermission } from '@literaclubs/shared';

/** A role as the person edits it: nothing is stored until the review applies it. */
export type RoleDraft = { name: string; description: string; permissions: PlatformPermission[] };

export type PermissionDiff = { added: PlatformPermission[]; removed: PlatformPermission[] };

/**
 * The draft that starts from the stored role. A key this build does not know yet stays in it untouched,
 * so applying the draft never takes that key out of the role.
 */
export function draftOf(role: RoleDetailDTO): RoleDraft {
  return { name: role.name, description: role.description, permissions: [...role.permissions] };
}

export function diffPermissions(
  original: readonly PlatformPermission[],
  draft: readonly PlatformPermission[],
): PermissionDiff {
  const before = new Set(original);
  const after = new Set(draft);
  return {
    added: inCatalogOrder(draft.filter((permission) => !before.has(permission))),
    removed: inCatalogOrder(original.filter((permission) => !after.has(permission))),
  };
}

/**
 * Puts my draft on top of a newer version of the role: what I added or removed is applied to its
 * permissions, and the name or description I changed wins over the new one; the ones I left alone
 * come from the new version.
 */
export function rebaseDraft(original: RoleDetailDTO, draft: RoleDraft, current: RoleDetailDTO): RoleDraft {
  const { added, removed } = diffPermissions(original.permissions, draft.permissions);
  const gone = new Set(removed);
  const permissions = new Set([...current.permissions.filter((permission) => !gone.has(permission)), ...added]);
  return {
    name: draft.name !== original.name ? draft.name : current.name,
    description: draft.description !== original.description ? draft.description : current.description,
    permissions: inCatalogOrder(permissions),
  };
}

export function isDraftDirty(original: RoleDetailDTO, draft: RoleDraft): boolean {
  return countChanges(original, draft) > 0;
}

/** Each permission that goes in or out, plus the name and the description when they changed. */
export function countChanges(original: RoleDetailDTO, draft: RoleDraft): number {
  const { added, removed } = diffPermissions(original.permissions, draft.permissions);
  const textChanges = Number(draft.name !== original.name) + Number(draft.description !== original.description);
  return added.length + removed.length + textChanges;
}

/** The draft with the permission ticked or unticked, in screen order. */
export function togglePermissionIn(draft: RoleDraft, permission: PlatformPermission): RoleDraft {
  const permissions = draft.permissions.includes(permission)
    ? draft.permissions.filter((held) => held !== permission)
    : [...draft.permissions, permission];
  return { ...draft, permissions: inCatalogOrder(permissions) };
}

/** Catalog keys in screen order, then any key this build does not know, as it came. */
function inCatalogOrder(permissions: Iterable<PlatformPermission>): PlatformPermission[] {
  const wanted = [...new Set(permissions)];
  const known = PLATFORM_PERMISSIONS.filter((permission) => wanted.includes(permission));
  const unknown = wanted.filter((permission) => !PLATFORM_PERMISSIONS.includes(permission));
  return [...known, ...unknown];
}

/** What the margin says beside one permission, read from the preview of the draft. */
export type PermissionEffect = {
  change: 'added' | 'removed';
  /** How many people start or stop having the permission. */
  people: number;
  /** Holders of this role who already had it (added) or keep it (removed) through another role. */
  coveredPeople: string[];
  coveringRoles: string[];
  needsConfirmation: boolean;
};

export function permissionEffectOf(
  preview: RoleChangePreviewDTO,
  permission: PlatformPermission,
): PermissionEffect | null {
  const count = preview.permissionCounts.find((entry) => entry.permission === permission);
  if (!count) return null;

  const grantingRoles = new Map<string, RoleRefDTO>(
    count.grantedBy.filter((role) => role.id !== preview.role.id).map((role) => [role.id, role]),
  );
  const covered = preview.people.filter((person) =>
    count.change === 'added' ? !person.gains.includes(permission) : !person.losses.includes(permission),
  );
  const coveringRoles = new Set(
    covered.flatMap((person) => person.coveredBy.filter((role) => grantingRoles.has(role.id)).map((role) => role.name)),
  );
  const confirmation = count.change === 'added' ? preview.confirmation.gained : preview.confirmation.lost;

  return {
    change: count.change,
    people: Math.abs(count.holdersAfter - count.holdersBefore),
    coveredPeople: covered.map((person) => person.account.name),
    coveringRoles: [...coveringRoles],
    needsConfirmation: confirmation.includes(permission),
  };
}
