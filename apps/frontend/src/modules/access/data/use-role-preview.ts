'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { RoleChangePreviewDTO, RoleDetailDTO } from '@literaclubs/access';
import { DEFAULT_API_ERROR } from '@/modules/account/data/auth.constant';
import { useRoleDraft } from '../components/role-draft-provider.component';
import type { RoleDraftRequest } from './access-api.client';
import { previewRoleChangeAction } from './access.actions';

/** Wait after the last change before asking the API for the effect of the draft. */
export const PREVIEW_DEBOUNCE_MS = 400;

export const ROLE_VERSION_CONFLICT = 'ROLE_VERSION_CONFLICT';

export type RolePreviewStatus = 'idle' | 'loading' | 'ready' | 'error';

export type RolePreview = {
  status: RolePreviewStatus;
  preview: RoleChangePreviewDTO | null;
  /** The role as stored now, when someone else changed it after the draft started (plan decision 5). */
  conflict: RoleDetailDTO | null;
  /** The API error codes of the last preview, to translate. */
  errors: string[];
  refresh(): void;
};

type PreviewAnswer = Omit<RolePreview, 'refresh' | 'status'> & { status: 'ready' | 'error' };

const IDLE: Omit<RolePreview, 'refresh'> = { status: 'idle', preview: null, conflict: null, errors: [] };

/**
 * The effect of the draft, measured by the API (`POST …/preview`, nothing stored) 400 ms after the last
 * change. A clean draft has no preview. While a newer request is on its way the last effect stays, with
 * the status `loading` (its conflict and error codes do not); an answer that arrives after a newer request
 * started is dropped.
 */
export function useRolePreview(): RolePreview {
  const { original, draft, isDirty } = useRoleDraft();
  const [answer, setAnswer] = useState<{ key: string; value: PreviewAnswer } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef('');

  const { ref, version } = original;
  const { name, description, permissions } = draft;
  const key = JSON.stringify([ref, version, name, description, permissions, attempt]);

  useEffect(() => {
    latest.current = key;
    if (!isDirty) return;
    const timer = window.setTimeout(async () => {
      const value = await requestPreview(ref, { name, description, permissions, expectedVersion: version });
      if (latest.current === key) setAnswer({ key, value });
    }, PREVIEW_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [key, isDirty, ref, version, name, description, permissions]);

  const refresh = useCallback(() => setAttempt((count) => count + 1), []);

  if (!isDirty) return { ...IDLE, refresh };
  // Only the last effect stays while loading: a conflict or error code belonged to the draft it answered,
  // and keeping it would show a resolved conflict again (after a rebase) until the next answer.
  if (answer?.key !== key) return { ...IDLE, preview: answer?.value.preview ?? null, status: 'loading', refresh };
  return { ...answer.value, refresh };
}

async function requestPreview(roleRef: string, request: RoleDraftRequest): Promise<PreviewAnswer> {
  try {
    const result = await previewRoleChangeAction(roleRef, request);
    if (result.ok) return { status: 'ready', preview: result.data, conflict: null, errors: [] };
    return {
      status: 'error',
      preview: null,
      conflict: conflictOf(result.errors, result.details),
      errors: result.errors,
    };
  } catch {
    // The server action itself failed (connection lost): the same code the API client uses for it.
    return { status: 'error', preview: null, conflict: null, errors: [DEFAULT_API_ERROR] };
  }
}

/** On `ROLE_VERSION_CONFLICT` the API sends the stored role as `details[0]`. */
export function conflictOf(errors: readonly string[], details: readonly unknown[]): RoleDetailDTO | null {
  if (!errors.includes(ROLE_VERSION_CONFLICT)) return null;
  const [current] = details;
  return isRoleDetail(current) ? current : null;
}

function isRoleDetail(value: unknown): value is RoleDetailDTO {
  if (typeof value !== 'object' || value === null) return false;
  const role: Partial<Record<keyof RoleDetailDTO, unknown>> = value;
  return (
    typeof role.id === 'string' &&
    typeof role.ref === 'string' &&
    typeof role.name === 'string' &&
    typeof role.description === 'string' &&
    typeof role.version === 'number' &&
    Array.isArray(role.permissions) &&
    Array.isArray(role.lockedPermissions) &&
    Array.isArray(role.unavailablePermissions)
  );
}
