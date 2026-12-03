import { ApiProperty, IntersectionType } from '@nestjs/swagger';
import {
  ACCESS_CHANGE_REASON_MAX_LENGTH,
  ROLE_DESCRIPTION_MAX_LENGTH,
  ROLE_NAME_MAX_LENGTH,
  ROLE_NAME_MIN_LENGTH,
} from '@literaclubs/access';
import {
  PLATFORM_PERMISSIONS,
  type ClubPermission,
  type PlatformPermission,
} from '@literaclubs/shared';

export class CreateRoleBody {
  @ApiProperty({
    example: 'Curadoria do catálogo',
    minLength: ROLE_NAME_MIN_LENGTH,
    maxLength: ROLE_NAME_MAX_LENGTH,
  })
  name!: string;

  @ApiProperty({
    example: 'Revisa e corrige livros do catálogo.',
    maxLength: ROLE_DESCRIPTION_MAX_LENGTH,
  })
  description!: string;
}

export class RoleDraftBody extends CreateRoleBody {
  @ApiProperty({
    description:
      'Every platform permission the role should hold after the change',
    enum: PLATFORM_PERMISSIONS,
    enumName: 'PlatformPermission',
    isArray: true,
    example: ['catalog.review', 'catalog.edit'],
  })
  permissions!: PlatformPermission[];

  @ApiProperty({
    description:
      'The role version the draft was made on; another version answers 409 ROLE_VERSION_CONFLICT',
    example: 3,
  })
  expectedVersion!: number;
}

export class ConfirmationBody {
  @ApiProperty({
    description:
      'Must be exactly true when a sensitive or critical permission is gained or lost; otherwise the change answers 400 CONFIRMATION_REQUIRED',
    example: true,
    required: false,
  })
  confirmed?: boolean;

  @ApiProperty({
    description: 'Why the change is made; stored in the change log',
    example: 'Nova pessoa no time de privacidade.',
    maxLength: ACCESS_CHANGE_REASON_MAX_LENGTH,
    required: false,
  })
  reason?: string;
}

/** The draft plus the confirmation and reason the change is applied with. */
export class ReviseRoleBody extends IntersectionType(
  RoleDraftBody,
  ConfirmationBody,
) {}

export class AssignRolesBody extends ConfirmationBody {
  @ApiProperty({
    description:
      'Refs of the roles to give: the key of a system role or the id of a team role',
    example: ['moderator'],
    type: [String],
  })
  roleRefs!: string[];
}

export class ClubModeratorDefaultsBody {
  @ApiProperty({
    description:
      'The delegable club permissions (ClubPermission with category delegable) to switch, each one to true or false; the ones left out keep their value',
    type: 'object',
    additionalProperties: { type: 'boolean' },
    example: { 'club.members.remove': true, 'club.settings.edit': false },
  })
  enabled!: Partial<Record<ClubPermission, boolean>>;

  @ApiProperty({
    description: 'Why the change is made; stored in the change log',
    example: 'Moderadores passam a remover membros.',
    maxLength: ACCESS_CHANGE_REASON_MAX_LENGTH,
    required: false,
  })
  reason?: string;
}
