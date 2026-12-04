import type { RoleChangePreviewDTO, RoleDetailDTO, RoleRefDTO } from '@literaclubs/access';
import type { PlatformPermission } from '@literaclubs/shared';
import { diffPermissions, type PermissionDiff } from './role-draft.util';

export type PreviewSummary = {
  /** Permissions that go in plus the ones that go out. */
  changeCount: number;
  /** "Aplicar e remover" (destructive) when someone loses a sensitive or critical permission. */
  applyKind: 'apply' | 'applyAndRemove';
  needsConfirmation: boolean;
};

export function summarizePreview(preview: RoleChangePreviewDTO): PreviewSummary {
  return {
    changeCount: preview.added.length + preview.removed.length,
    applyKind: preview.confirmation.lost.length > 0 ? 'applyAndRemove' : 'apply',
    needsConfirmation: preview.confirmation.required,
  };
}

/** A permission name inside a sentence: "Banir contas" → "banir contas". */
export function lowerFirst(text: string, locale: string): string {
  const [first = '', ...rest] = text;
  return first.toLocaleLowerCase(locale) + rest.join('');
}

/** The avatar letters: first and last name ("Maria da Silva Couto" → "MC"). */
export function initialsOf(name: string, locale: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  return [first, last].map((word) => (word ? [...word][0].toLocaleUpperCase(locale) : '')).join('');
}

/** A removed permission that other roles still give: who keeps it after the change (C4). */
export type RemainingHolders = { permission: PlatformPermission; roles: RoleRefDTO[]; people: number };

export function remainingHoldersOf(preview: RoleChangePreviewDTO): RemainingHolders[] {
  return preview.permissionCounts
    .filter((count) => count.change === 'removed' && count.holdersAfter > 0)
    .map((count) => ({
      permission: count.permission,
      roles: count.grantedBy.filter((role) => role.id !== preview.role.id),
      people: count.holdersAfter,
    }))
    .filter((entry) => entry.roles.length > 0);
}

export type ConfirmationParty = { permissions: PlatformPermission[]; people: string[] };

/**
 * What the confirmation names: the sensitive or critical permissions the role gains or loses, and the
 * holders who actually gain or lose them (someone who keeps one through another role is not named).
 */
export function confirmationPartiesOf(preview: RoleChangePreviewDTO): {
  gained: ConfirmationParty;
  lost: ConfirmationParty;
} {
  const { gained, lost } = preview.confirmation;
  const peopleWith = (side: 'gains' | 'losses', guarded: readonly PlatformPermission[]) =>
    preview.people
      .filter((person) => person[side].some((permission) => guarded.includes(permission)))
      .map((person) => person.account.name);

  return {
    gained: { permissions: [...gained], people: peopleWith('gains', gained) },
    lost: { permissions: [...lost], people: peopleWith('losses', lost) },
  };
}

/** What someone else changed between the version I read and the one stored now (plan decision 5). */
export function conflictChangesOf(
  original: Pick<RoleDetailDTO, 'permissions' | 'name' | 'description'>,
  current: Pick<RoleDetailDTO, 'permissions' | 'name' | 'description'>,
): PermissionDiff & { textChanged: boolean } {
  return {
    ...diffPermissions(original.permissions, current.permissions),
    textChanged: original.name !== current.name || original.description !== current.description,
  };
}
