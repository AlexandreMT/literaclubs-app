import { ApiProperty } from '@nestjs/swagger';
import {
  AccessErrors,
  SYSTEM_ROLE_KEYS,
  type PermissionCountDTO,
  type SystemRoleKey,
  type TeamRoleLock,
} from '@literaclubs/access';
import {
  CLUB_PERMISSION_CATEGORIES,
  CLUB_PERMISSIONS,
  PERMISSION_AREAS,
  PERMISSION_FLAGS,
  PERMISSION_SCOPES,
  PLATFORM_PERMISSIONS,
  type ClubPermission,
  type ClubPermissionCategory,
  type Permission,
  type PermissionArea,
  type PermissionFlag,
  type PermissionScope,
  type PlatformPermission,
} from '@literaclubs/shared';

const PERMISSIONS: readonly Permission[] = [
  ...PLATFORM_PERMISSIONS,
  ...CLUB_PERMISSIONS,
];

// The domain types `change` as this union and exports no list of it; `satisfies` keeps each value one it accepts.
const PERMISSION_COUNT_CHANGES = [
  'added',
  'removed',
] as const satisfies readonly PermissionCountDTO['change'][];

const TEAM_ROLE_LOCKS: readonly TeamRoleLock[] = [
  AccessErrors.CANNOT_REMOVE_OWN_SUPER_ADMIN,
  AccessErrors.LAST_SUPER_ADMIN,
];

const ID_EXAMPLE = '0b7c1e2a-5f3d-4a8e-9c61-2d4f8e7a1b90';
const DATE_TIME_EXAMPLE = '2026-12-03T14:30:00.000Z';

export class MyAccessResponse {
  @ApiProperty({
    description:
      'The platform permissions the account holds now: the union of its roles, in catalog order',
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: ['reports.review', 'content.hide'],
  })
  platform!: PlatformPermission[];
}

export class PermissionDefinitionResponse {
  @ApiProperty({
    enum: PERMISSIONS,
    enumName: 'Permission',
    example: 'reports.review',
  })
  key!: Permission;

  @ApiProperty({
    enum: PERMISSION_SCOPES,
    enumName: 'PermissionScope',
    example: 'platform',
  })
  scope!: PermissionScope;

  @ApiProperty({
    enum: PERMISSION_AREAS,
    enumName: 'PermissionArea',
    example: 'moderation',
  })
  area!: PermissionArea;

  @ApiProperty({
    description:
      'sensitive (personal data) or critical (access control); null for the others',
    enum: PERMISSION_FLAGS,
    enumName: 'PermissionFlag',
    nullable: true,
    example: null,
  })
  flag!: PermissionFlag | null;

  @ApiProperty({
    description:
      'Club permissions only: delegable to a moderator or owner_only; null on platform permissions',
    enum: CLUB_PERMISSION_CATEGORIES,
    enumName: 'ClubPermissionCategory',
    nullable: true,
    example: null,
  })
  category!: ClubPermissionCategory | null;

  @ApiProperty({
    description:
      'Delegable club permissions only: whether a new moderator gets it out of the box; null on the others',
    nullable: true,
    example: null,
  })
  moderatorDefault!: boolean | null;
}

export class RoleRefResponse {
  @ApiProperty({
    description:
      'How the routes name the role: the key of a system role, the id of a team role',
    example: 'moderator',
  })
  ref!: string;

  @ApiProperty({ example: ID_EXAMPLE, format: 'uuid' })
  id!: string;

  @ApiProperty({
    description: 'The key of a system role; null on team roles',
    enum: SYSTEM_ROLE_KEYS,
    enumName: 'SystemRoleKey',
    nullable: true,
    example: 'moderator',
  })
  key!: SystemRoleKey | null;

  @ApiProperty({ example: 'Moderação' })
  name!: string;
}

export class ActorResponse {
  @ApiProperty({ example: ID_EXAMPLE, format: 'uuid' })
  id!: string;

  @ApiProperty({
    description: 'null when the directory no longer knows the account',
    nullable: true,
    example: 'Ana Souza',
  })
  name!: string | null;
}

export class AccountSummaryResponse {
  @ApiProperty({ example: ID_EXAMPLE, format: 'uuid' })
  id!: string;

  @ApiProperty({ example: 'Ana Souza' })
  name!: string;

  @ApiProperty({ example: 'ana.souza@exemplo.com', format: 'email' })
  email!: string;

  @ApiProperty({ example: DATE_TIME_EXAMPLE, format: 'date-time' })
  createdAt!: string;
}

export class RoleDetailResponse extends RoleRefResponse {
  @ApiProperty({ example: 'Analisa denúncias e oculta conteúdo.' })
  description!: string;

  @ApiProperty({ example: true })
  isSystem!: boolean;

  @ApiProperty({
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: ['reports.review', 'content.hide'],
  })
  permissions!: PlatformPermission[];

  @ApiProperty({
    description: 'Permissions that cannot be taken out of the role',
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: [],
  })
  lockedPermissions!: PlatformPermission[];

  @ApiProperty({
    description: 'Permissions that cannot be put into the role',
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: ['roles.manage'],
  })
  unavailablePermissions!: PlatformPermission[];

  @ApiProperty({
    description: 'Whether the role can be given to a person',
    example: true,
  })
  assignable!: boolean;

  @ApiProperty({
    description: 'Sent back as expectedVersion when the role is changed',
    example: 3,
  })
  version!: number;

  @ApiProperty({
    description:
      'People who hold the role (the user role counts every account)',
    example: 4,
  })
  peopleCount!: number;

  @ApiProperty({ example: DATE_TIME_EXAMPLE, format: 'date-time' })
  updatedAt!: string;

  @ApiProperty({
    description: 'Who made the last change; null is the system',
    type: ActorResponse,
    nullable: true,
  })
  updatedBy!: ActorResponse | null;
}

export class PermissionCountResponse {
  @ApiProperty({
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    example: 'account.view_personal',
  })
  permission!: PlatformPermission;

  @ApiProperty({
    description: 'Whether the draft puts the permission in or takes it out',
    enum: PERMISSION_COUNT_CHANGES,
    enumName: 'PermissionCountChange',
    example: 'added',
  })
  change!: PermissionCountDTO['change'];

  @ApiProperty({
    description: 'The roles that grant the permission today, in screen order',
    type: [RoleRefResponse],
  })
  grantedBy!: RoleRefResponse[];

  @ApiProperty({
    description: 'People holding the permission now, through any role',
    example: 2,
  })
  holdersBefore!: number;

  @ApiProperty({
    description: 'People holding the permission after the change',
    example: 5,
  })
  holdersAfter!: number;
}

export class PersonEffectResponse {
  @ApiProperty({ type: AccountSummaryResponse })
  account!: AccountSummaryResponse;

  @ApiProperty({
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: ['account.view_personal'],
  })
  gains!: PlatformPermission[];

  @ApiProperty({
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: [],
  })
  losses!: PlatformPermission[];

  @ApiProperty({
    description:
      "The person's other roles that grant any of the permissions entering or leaving the role",
    type: [RoleRefResponse],
  })
  coveredBy!: RoleRefResponse[];

  @ApiProperty({ example: true })
  opensPanelBefore!: boolean;

  @ApiProperty({ example: true })
  opensPanelAfter!: boolean;
}

export class ConfirmationResponse {
  @ApiProperty({
    description:
      'Whether applying needs confirmed: true (a sensitive or critical permission is gained or lost)',
    example: true,
  })
  required!: boolean;

  @ApiProperty({
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: ['account.view_personal'],
  })
  gained!: PlatformPermission[];

  @ApiProperty({
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: [],
  })
  lost!: PlatformPermission[];
}

export class RoleChangePreviewResponse {
  @ApiProperty({ type: RoleRefResponse })
  role!: RoleRefResponse;

  @ApiProperty({
    description: 'The stored version the preview was measured against',
    example: 3,
  })
  version!: number;

  @ApiProperty({
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: ['account.view_personal'],
  })
  added!: PlatformPermission[];

  @ApiProperty({
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: [],
  })
  removed!: PlatformPermission[];

  @ApiProperty({ type: [PermissionCountResponse] })
  permissionCounts!: PermissionCountResponse[];

  @ApiProperty({
    description: 'Holders of the role: who changes first, then by name',
    type: [PersonEffectResponse],
  })
  people!: PersonEffectResponse[];

  @ApiProperty({ example: 4 })
  peopleTotal!: number;

  @ApiProperty({ example: 3 })
  peopleChanging!: number;

  @ApiProperty({ type: ConfirmationResponse })
  confirmation!: ConfirmationResponse;
}

export class ReviseRoleResponse {
  @ApiProperty({ type: RoleRefResponse })
  role!: RoleRefResponse;

  @ApiProperty({ description: 'The new version of the role', example: 4 })
  version!: number;

  @ApiProperty({
    description: 'People whose permissions changed',
    example: 3,
  })
  peopleChanging!: number;
}

export class AffectedAccountResponse {
  @ApiProperty({ example: ID_EXAMPLE, format: 'uuid' })
  accountId!: string;

  @ApiProperty({
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: ['account.view_personal'],
  })
  losses!: PlatformPermission[];
}

export class DeleteRoleResponse {
  @ApiProperty({
    description: 'Everyone who held the role, with what they lost',
    type: [AffectedAccountResponse],
  })
  affected!: AffectedAccountResponse[];
}

export class TeamRoleResponse {
  @ApiProperty({ type: RoleRefResponse })
  role!: RoleRefResponse;

  @ApiProperty({ example: DATE_TIME_EXAMPLE, format: 'date-time' })
  assignedAt!: string;

  @ApiProperty({
    description: 'Who gave the role; null is the system',
    type: ActorResponse,
    nullable: true,
  })
  assignedBy!: ActorResponse | null;

  @ApiProperty({
    description: 'Why the role cannot be taken away now; null when it can',
    enum: TEAM_ROLE_LOCKS,
    enumName: 'TeamRoleLock',
    nullable: true,
    example: null,
  })
  lock!: TeamRoleLock | null;
}

export class TeamMemberResponse {
  @ApiProperty({ type: AccountSummaryResponse })
  account!: AccountSummaryResponse;

  @ApiProperty({ type: [TeamRoleResponse] })
  roles!: TeamRoleResponse[];
}

export class AccountLookupResponse {
  @ApiProperty({ type: AccountSummaryResponse })
  account!: AccountSummaryResponse;

  @ApiProperty({
    description: 'The roles the account holds now, in screen order',
    type: [RoleRefResponse],
  })
  roles!: RoleRefResponse[];
}

export class AssignRolesResponse {
  @ApiProperty({ example: ID_EXAMPLE, format: 'uuid' })
  accountId!: string;

  @ApiProperty({
    description: 'Platform permissions the account holds after the change',
    example: 9,
  })
  permissionCount!: number;

  @ApiProperty({
    description: 'How many of them give access to personal data',
    example: 3,
  })
  sensitivePermissionCount!: number;

  @ApiProperty({
    description: 'Whether the account now opens the admin panel',
    example: true,
  })
  opensPanel!: boolean;
}

export class UnassignRoleResponse {
  @ApiProperty({ example: ID_EXAMPLE, format: 'uuid' })
  accountId!: string;

  @ApiProperty({
    description: 'Permissions no other role of the account still grants',
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: ['account.view_personal'],
  })
  lostPermissions!: PlatformPermission[];

  @ApiProperty({
    description: 'Whether the account still opens the admin panel',
    example: false,
  })
  opensPanel!: boolean;
}

export class ClubModeratorDefaultResponse {
  @ApiProperty({
    enum: CLUB_PERMISSIONS,
    enumName: 'ClubPermission',
    example: 'club.members.approve',
  })
  permission!: ClubPermission;

  @ApiProperty({ example: true })
  enabled!: boolean;
}

export class ClubModeratorDefaultsResponse {
  @ApiProperty({
    description:
      'Each delegable club permission with whether a new moderator gets it',
    type: [ClubModeratorDefaultResponse],
  })
  delegable!: ClubModeratorDefaultResponse[];

  @ApiProperty({
    description: 'Club permissions only the owner has; never a default',
    enum: CLUB_PERMISSIONS,
    enumName: 'ClubPermission',
    isArray: true,
    example: ['club.moderators.manage', 'club.transfer', 'club.delete'],
  })
  ownerOnly!: ClubPermission[];
}
