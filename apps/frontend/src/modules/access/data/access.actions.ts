'use server';

import type {
  AccountLookupDTO,
  AssignRolesOutput,
  ClubModeratorDefaultsDTO,
  DeleteRoleOutput,
  ReviseRoleOutput,
  RoleChangePreviewDTO,
  RoleRefDTO,
  UnassignRoleOutput,
} from '@literaclubs/access';
import type { ApiResult } from '@/modules/account/data/auth-api.client';
import {
  assignRoles,
  createRole,
  deleteRole,
  lookUpAccount,
  previewRoleChange,
  reviseRole,
  saveClubModeratorDefaults,
  unassignRole,
  type AssignRolesRequest,
  type ClubModeratorDefaultsRequest,
  type ConfirmationRequest,
  type ReviseRoleRequest,
  type RoleDraftRequest,
  type RoleTextRequest,
} from './access-api.client';

// The API calls of the access screens' client components. Each runs on the server with the session
// token (`authenticatedFetch`); the API checks `roles.manage` on every route.

export type ActionResult<T> = { ok: true; data: T } | { ok: false; errors: string[]; details: unknown[] };

export async function previewRoleChangeAction(
  roleRef: string,
  draft: RoleDraftRequest,
): Promise<ActionResult<RoleChangePreviewDTO>> {
  return actionResultOf(await previewRoleChange(roleRef, draft));
}

export async function createRoleAction(role: RoleTextRequest): Promise<ActionResult<RoleRefDTO>> {
  return actionResultOf(await createRole(role));
}

export async function reviseRoleAction(
  roleRef: string,
  draft: ReviseRoleRequest,
): Promise<ActionResult<ReviseRoleOutput>> {
  return actionResultOf(await reviseRole(roleRef, draft));
}

export async function deleteRoleAction(
  roleRef: string,
  confirmation: ConfirmationRequest,
): Promise<ActionResult<DeleteRoleOutput>> {
  return actionResultOf(await deleteRole(roleRef, confirmation));
}

export async function lookUpAccountAction(email: string): Promise<ActionResult<AccountLookupDTO>> {
  return actionResultOf(await lookUpAccount(email));
}

export async function assignRolesAction(
  accountId: string,
  request: AssignRolesRequest,
): Promise<ActionResult<AssignRolesOutput>> {
  return actionResultOf(await assignRoles(accountId, request));
}

export async function unassignRoleAction(
  accountId: string,
  roleRef: string,
  confirmation: ConfirmationRequest,
): Promise<ActionResult<UnassignRoleOutput>> {
  return actionResultOf(await unassignRole(accountId, roleRef, confirmation));
}

export async function saveClubModeratorDefaultsAction(
  request: ClubModeratorDefaultsRequest,
): Promise<ActionResult<ClubModeratorDefaultsDTO>> {
  return actionResultOf(await saveClubModeratorDefaults(request));
}

// The HTTP status stays on the server; the client reads the codes and their details.
function actionResultOf<T>(result: ApiResult<T>): ActionResult<T> {
  return result.ok ? result : { ok: false, errors: result.errors, details: result.details };
}
