import 'server-only';

import { isPlatformPermission, type ClubPermission, type PlatformPermission } from '@literaclubs/shared';
import type {
  AccountLookupDTO,
  AssignRolesOutput,
  ClubModeratorDefaultsDTO,
  DeleteRoleOutput,
  ReviseRoleOutput,
  RoleChangePreviewDTO,
  RoleDetailDTO,
  RoleRefDTO,
  TeamMemberDTO,
  UnassignRoleOutput,
} from '@literaclubs/access';
import { authenticatedJson, type ApiResult } from '@/modules/auth/data/auth-api.client';

/** `GET /me/access` did not answer the permissions; each caller decides what that means (plan decision 10). */
export class AccessUnavailableError extends Error {
  constructor(readonly status: number) {
    super(`The platform permissions could not be read (status ${status})`);
    this.name = 'AccessUnavailableError';
  }
}

export type RoleTextRequest = { name: string; description: string };
export type RoleDraftRequest = RoleTextRequest & { expectedVersion: number; permissions: PlatformPermission[] };
/** `confirmed` acknowledges a sensitive or critical change; `reason` goes to the change log. */
export type ConfirmationRequest = { confirmed?: boolean; reason?: string };
export type ReviseRoleRequest = RoleDraftRequest & ConfirmationRequest;
export type AssignRolesRequest = ConfirmationRequest & { roleRefs: string[] };
export type ClubModeratorDefaultsRequest = { enabled: Partial<Record<ClubPermission, boolean>>; reason?: string };

/** The signed-in person's platform permissions, without the keys this build does not know yet. */
export async function fetchMyAccess(): Promise<PlatformPermission[]> {
  const result = await authenticatedJson('/me/access', undefined, isMyAccess);
  if (!result.ok) throw new AccessUnavailableError(result.status);
  return result.data.platform.filter(isPlatformPermission);
}

export function fetchRoles(): Promise<ApiResult<RoleDetailDTO[]>> {
  return authenticatedJson('/access/roles', undefined, isListOf(isRoleDetail));
}

export function fetchRole(roleRef: string): Promise<ApiResult<RoleDetailDTO>> {
  return authenticatedJson(rolePath(roleRef), undefined, isRoleDetail);
}

export function previewRoleChange(roleRef: string, draft: RoleDraftRequest): Promise<ApiResult<RoleChangePreviewDTO>> {
  return authenticatedJson(`${rolePath(roleRef)}/preview`, jsonRequest('POST', draft), isRoleChangePreview);
}

export function createRole(role: RoleTextRequest): Promise<ApiResult<RoleRefDTO>> {
  return authenticatedJson('/access/roles', jsonRequest('POST', role), isRoleRef);
}

export function reviseRole(roleRef: string, draft: ReviseRoleRequest): Promise<ApiResult<ReviseRoleOutput>> {
  return authenticatedJson(rolePath(roleRef), jsonRequest('PUT', draft), isReviseRoleOutput);
}

export function deleteRole(roleRef: string, confirmation: ConfirmationRequest): Promise<ApiResult<DeleteRoleOutput>> {
  return authenticatedJson(rolePath(roleRef), jsonRequest('DELETE', confirmation), isDeleteRoleOutput);
}

export function fetchTeam(search?: string): Promise<ApiResult<TeamMemberDTO[]>> {
  const query = search ? `?${new URLSearchParams({ search })}` : '';
  return authenticatedJson(`/access/people${query}`, undefined, isListOf(isTeamMember));
}

export function lookUpAccount(email: string): Promise<ApiResult<AccountLookupDTO>> {
  return authenticatedJson(`/access/accounts/lookup?${new URLSearchParams({ email })}`, undefined, isAccountLookup);
}

export function assignRoles(accountId: string, request: AssignRolesRequest): Promise<ApiResult<AssignRolesOutput>> {
  return authenticatedJson(`${accountPath(accountId)}/roles`, jsonRequest('POST', request), isAssignRolesOutput);
}

export function unassignRole(
  accountId: string,
  roleRef: string,
  confirmation: ConfirmationRequest,
): Promise<ApiResult<UnassignRoleOutput>> {
  return authenticatedJson(
    `${accountPath(accountId)}/roles/${encodeURIComponent(roleRef)}`,
    jsonRequest('DELETE', confirmation),
    isUnassignRoleOutput,
  );
}

export function fetchClubModeratorDefaults(): Promise<ApiResult<ClubModeratorDefaultsDTO>> {
  return authenticatedJson('/access/club-moderator-defaults', undefined, isClubModeratorDefaults);
}

export function saveClubModeratorDefaults(
  request: ClubModeratorDefaultsRequest,
): Promise<ApiResult<ClubModeratorDefaultsDTO>> {
  return authenticatedJson('/access/club-moderator-defaults', jsonRequest('PUT', request), isClubModeratorDefaults);
}

function rolePath(roleRef: string): string {
  return `/access/roles/${encodeURIComponent(roleRef)}`;
}

function accountPath(accountId: string): string {
  return `/access/accounts/${encodeURIComponent(accountId)}`;
}

function jsonRequest(method: 'POST' | 'PUT' | 'DELETE', body: object): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  };
}

// Shape checks: enough to trust the fields the screens read, not a full schema of every DTO.

type Guard<T> = (value: unknown) => value is T;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isListOf<T>(isItem: Guard<T>): Guard<T[]> {
  return (value: unknown): value is T[] => Array.isArray(value) && value.every(isItem);
}

const isString = (value: unknown): value is string => typeof value === 'string';
const isStringList = isListOf(isString);

function isMyAccess(value: unknown): value is { platform: string[] } {
  return isRecord(value) && isStringList(value.platform);
}

function hasRoleRef(value: Record<string, unknown>): boolean {
  return isString(value.ref) && isString(value.id) && isString(value.name);
}

function isRoleRef(value: unknown): value is RoleRefDTO {
  return isRecord(value) && hasRoleRef(value);
}

function isRoleDetail(value: unknown): value is RoleDetailDTO {
  return (
    isRecord(value) &&
    hasRoleRef(value) &&
    isStringList(value.permissions) &&
    isStringList(value.lockedPermissions) &&
    isStringList(value.unavailablePermissions) &&
    typeof value.version === 'number'
  );
}

function isRoleChangePreview(value: unknown): value is RoleChangePreviewDTO {
  return (
    isRecord(value) &&
    isRoleRef(value.role) &&
    typeof value.version === 'number' &&
    Array.isArray(value.permissionCounts) &&
    Array.isArray(value.people) &&
    isRecord(value.confirmation)
  );
}

function isReviseRoleOutput(value: unknown): value is ReviseRoleOutput {
  return isRecord(value) && isRoleRef(value.role) && typeof value.version === 'number';
}

function isDeleteRoleOutput(value: unknown): value is DeleteRoleOutput {
  return isRecord(value) && Array.isArray(value.affected);
}

function isAccountSummary(value: unknown): boolean {
  return isRecord(value) && isString(value.id) && isString(value.name) && isString(value.email);
}

function isTeamMember(value: unknown): value is TeamMemberDTO {
  return isRecord(value) && isAccountSummary(value.account) && Array.isArray(value.roles);
}

function isAccountLookup(value: unknown): value is AccountLookupDTO {
  return isRecord(value) && isAccountSummary(value.account) && isListOf(isRoleRef)(value.roles);
}

function isAssignRolesOutput(value: unknown): value is AssignRolesOutput {
  return isRecord(value) && isString(value.accountId) && typeof value.opensPanel === 'boolean';
}

function isUnassignRoleOutput(value: unknown): value is UnassignRoleOutput {
  return (
    isRecord(value) &&
    isString(value.accountId) &&
    isStringList(value.lostPermissions) &&
    typeof value.opensPanel === 'boolean'
  );
}

function isClubModeratorDefaults(value: unknown): value is ClubModeratorDefaultsDTO {
  return isRecord(value) && Array.isArray(value.delegable) && isStringList(value.ownerOnly);
}
