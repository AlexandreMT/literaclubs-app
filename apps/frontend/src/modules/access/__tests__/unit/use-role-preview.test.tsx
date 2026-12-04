import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { RoleChangePreviewDTO, RoleDetailDTO } from '@literaclubs/access';
import type { RoleDraftRequest } from '../../data/access-api.client';
import type { ActionResult } from '../../data/access.actions';
import { DISPLAY_TIME_ZONE } from '@/i18n/locales';
import ptBR from '../../../../../messages/pt-BR.json';
import { RoleDraftProvider, useRoleDraft } from '../../components/role-draft-provider.component';
import { PREVIEW_DEBOUNCE_MS, useRolePreview } from '../../data/use-role-preview';

type PreviewResult = ActionResult<RoleChangePreviewDTO>;

const { previewRoleChangeAction } = vi.hoisted(() => ({
  previewRoleChangeAction: vi.fn<(roleRef: string, draft: RoleDraftRequest) => Promise<PreviewResult>>(),
}));

vi.mock('@/modules/access/data/access.actions', () => ({ previewRoleChangeAction }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

beforeEach(() => {
  vi.useFakeTimers();
  previewRoleChangeAction.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

const moderator: RoleDetailDTO = {
  ref: 'moderator',
  id: '00000000-0000-4000-8000-0000000000a2',
  key: 'moderator',
  name: 'Moderação',
  description: 'Cuida das denúncias e do que aparece nos clubes.',
  isSystem: true,
  permissions: ['reports.review', 'links.manage'],
  lockedPermissions: [],
  unavailablePermissions: ['roles.manage'],
  assignable: true,
  version: 4,
  peopleCount: 0,
  updatedAt: '2026-11-28T12:00:00.000Z',
  updatedBy: null,
};

const moderatorV5: RoleDetailDTO = {
  ...moderator,
  permissions: ['reports.review', 'links.manage', 'metrics.view'],
  version: 5,
  updatedAt: '2026-12-03T17:32:00.000Z',
  updatedBy: { id: '00000000-0000-4000-8000-000000000002', name: 'Tomás Ribeiro' },
};

function previewOf(version: number): RoleChangePreviewDTO {
  return {
    role: { ref: moderator.ref, id: moderator.id, key: 'moderator', name: moderator.name },
    version,
    added: [],
    removed: [],
    permissionCounts: [],
    people: [],
    peopleTotal: 0,
    peopleChanging: 0,
    confirmation: { required: false, gained: [], lost: [] },
  };
}

function deferred() {
  let resolve: (result: PreviewResult) => void = () => {};
  const promise = new Promise<PreviewResult>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="pt-BR" timeZone={DISPLAY_TIME_ZONE} messages={ptBR}>
      <RoleDraftProvider role={moderator}>{children}</RoleDraftProvider>
    </NextIntlClientProvider>
  );
}

function renderPreview() {
  return renderHook(() => ({ draft: useRoleDraft(), preview: useRolePreview() }), { wrapper });
}

/** Lets the debounce fire and the mocked action's promise settle. */
async function wait(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

test('asks for the effect 400 ms after the last change, once for a burst of changes', async () => {
  previewRoleChangeAction.mockResolvedValue({ ok: true, data: previewOf(4) });
  const { result } = renderPreview();
  expect(result.current.preview.status).toBe('idle');

  act(() => result.current.draft.togglePermission('account.ban'));
  await wait(PREVIEW_DEBOUNCE_MS - 100);
  act(() => result.current.draft.togglePermission('metrics.view'));
  await wait(PREVIEW_DEBOUNCE_MS - 1);
  expect(previewRoleChangeAction).not.toHaveBeenCalled();
  expect(result.current.preview.status).toBe('loading');

  await wait(1);
  expect(previewRoleChangeAction).toHaveBeenCalledTimes(1);
  expect(previewRoleChangeAction.mock.lastCall?.[1].permissions).toEqual([
    'reports.review',
    'account.ban',
    'links.manage',
    'metrics.view',
  ]);
  expect(result.current.preview.status).toBe('ready');
});

test('an older answer that arrives after a newer one does not overwrite it', async () => {
  const older = deferred();
  const newer = deferred();
  previewRoleChangeAction.mockReturnValueOnce(older.promise).mockReturnValueOnce(newer.promise);
  const { result } = renderPreview();

  act(() => result.current.draft.togglePermission('account.ban'));
  await wait(PREVIEW_DEBOUNCE_MS);
  act(() => result.current.draft.togglePermission('metrics.view'));
  await wait(PREVIEW_DEBOUNCE_MS);
  expect(previewRoleChangeAction).toHaveBeenCalledTimes(2);

  await act(async () => newer.resolve({ ok: true, data: previewOf(2) }));
  await act(async () => older.resolve({ ok: true, data: previewOf(1) }));
  expect(result.current.preview.status).toBe('ready');
  expect(result.current.preview.preview?.version).toBe(2);
});

test('after "load the new version with my draft" the old conflict and its error are gone', async () => {
  previewRoleChangeAction.mockResolvedValueOnce({
    ok: false,
    errors: ['ROLE_VERSION_CONFLICT'],
    details: [moderatorV5],
  });
  const { result } = renderPreview();
  act(() => result.current.draft.togglePermission('account.ban'));
  await wait(PREVIEW_DEBOUNCE_MS);
  expect(result.current.preview.conflict).toEqual(moderatorV5);

  const conflict = result.current.preview.conflict;
  act(() => {
    if (conflict) result.current.draft.rebase(conflict);
  });
  expect(result.current.preview.status).toBe('loading');
  expect(result.current.preview.conflict).toBeNull();
  expect(result.current.preview.errors).toEqual([]);
  expect(result.current.draft.original.version).toBe(5);
});

test('while a new answer is on its way the last effect stays on screen', async () => {
  previewRoleChangeAction.mockResolvedValue({ ok: true, data: previewOf(4) });
  const { result } = renderPreview();
  act(() => result.current.draft.togglePermission('account.ban'));
  await wait(PREVIEW_DEBOUNCE_MS);

  act(() => result.current.draft.togglePermission('metrics.view'));
  expect(result.current.preview.status).toBe('loading');
  expect(result.current.preview.preview?.version).toBe(4);
});
