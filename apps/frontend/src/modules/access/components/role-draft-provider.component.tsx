'use client';

import { createContext, use, useState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import type { RoleDetailDTO } from '@literaclubs/access';
import type { PlatformPermission } from '@literaclubs/shared';
import {
  countChanges,
  diffPermissions,
  draftOf,
  rebaseDraft,
  togglePermissionIn,
  type RoleDraft,
} from '../data/role-draft.util';
import { useLeaveGuard } from '../data/use-leave-guard';
import { LeaveDraftDialog } from './leave-draft-dialog.component';

export type RoleDraftContextValue = {
  /** The stored role the draft started from (or was rebased onto). */
  original: RoleDetailDTO;
  draft: RoleDraft;
  isDirty: boolean;
  added: PlatformPermission[];
  removed: PlatformPermission[];
  setName(value: string): void;
  setDescription(value: string): void;
  togglePermission(permission: PlatformPermission): void;
  discard(): void;
  /** Takes a newer stored version (a conflict) and keeps my changes on top of it. */
  rebase(current: RoleDetailDTO): void;
  /** The draft was stored: leaving no longer asks. */
  markApplied(): void;
};

const RoleDraftContext = createContext<RoleDraftContextValue | null>(null);

export function useRoleDraft(): RoleDraftContextValue {
  const context = use(RoleDraftContext);
  if (!context) throw new Error('useRoleDraft is used outside a RoleDraftProvider');
  return context;
}

/** The base role and its draft; they change together. */
type DraftState = { original: RoleDetailDTO; draft: RoleDraft; applied: boolean };

/**
 * Holds the role draft in client state for the role's layout, so it survives going to the review and
 * back, but not a reload (plan: "Rascunho e prova"). Leaving the role's pages with unapplied changes asks first.
 */
export function RoleDraftProvider({ role, children }: { role: RoleDetailDTO; children: ReactNode }) {
  const t = useTranslations('access.leave');
  const [state, setState] = useState<DraftState>(() => fresh(role));
  const [loaded, setLoaded] = useState(role);

  // A newer read of the role (a refresh) replaces a clean or applied draft; a dirty one keeps going,
  // and the review reports the conflict.
  if (role !== loaded) {
    setLoaded(role);
    const isOtherRole = role.id !== state.original.id;
    if (isOtherRole || state.applied || countChanges(state.original, state.draft) === 0) setState(fresh(role));
  }

  const { original, draft, applied } = state;
  const isDirty = !applied && countChanges(original, draft) > 0;
  const { added, removed } = diffPermissions(original.permissions, draft.permissions);
  const guard = useLeaveGuard(isDirty, `/admin/roles/${encodeURIComponent(original.ref)}`);

  const updateDraft = (change: (current: RoleDraft) => RoleDraft) =>
    setState((current) => ({ ...current, draft: change(current.draft), applied: false }));

  const value: RoleDraftContextValue = {
    original,
    draft,
    isDirty,
    added,
    removed,
    setName: (name) => updateDraft((current) => ({ ...current, name })),
    setDescription: (description) => updateDraft((current) => ({ ...current, description })),
    togglePermission: (permission) => updateDraft((current) => togglePermissionIn(current, permission)),
    discard: () => setState((current) => fresh(current.original)),
    rebase: (next) =>
      setState((current) => ({
        original: next,
        draft: rebaseDraft(current.original, current.draft, next),
        applied: false,
      })),
    markApplied: () => setState((current) => ({ ...current, applied: true })),
  };

  return (
    <RoleDraftContext value={value}>
      {children}
      <LeaveDraftDialog
        open={guard.pendingHref !== null}
        title={t('title')}
        description={t('description', { count: countChanges(original, draft), role: original.name })}
        onLeave={() => {
          // Next keeps the page it leaves mounted (hidden): without this, coming back would bring the draft back.
          value.discard();
          guard.confirmLeave();
        }}
        onStay={guard.cancelLeave}
      />
    </RoleDraftContext>
  );
}

function fresh(role: RoleDetailDTO): DraftState {
  return { original: role, draft: draftOf(role), applied: false };
}
