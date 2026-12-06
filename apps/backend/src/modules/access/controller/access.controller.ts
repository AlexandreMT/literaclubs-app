import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  AccessErrors,
  AssignRoles,
  CreateRole,
  DeleteRole,
  GetClubModeratorDefaults,
  GetRole,
  ListRoles,
  ListTeam,
  LookUpAccount,
  PreviewRoleChange,
  ReviseRole,
  type RoleDetailDTO,
  SaveClubModeratorDefaults,
  UnassignRole,
} from '@literaclubs/access';
import { PERMISSION_CATALOG, type Result } from '@literaclubs/shared';
import { PrismaService } from '../../../db/prisma.service';
import { CurrentUser } from '../../../shared/decorators';
import { ApiErrorResponse, unexpectedError } from '../../../shared/errors';
import { AccountDirectoryPrisma } from '../../account/provider/account-directory.prisma';
import { RequirePermission } from '../guard/require-permission.decorator';
import { AccessChangePrisma } from '../provider/access-change.prisma';
import { AccountRolePrisma } from '../provider/account-role.prisma';
import { ClubModeratorDefaultPrisma } from '../provider/club-moderator-default.prisma';
import { RolePrisma } from '../provider/role.prisma';
import {
  AssignRolesBody,
  ClubModeratorDefaultsBody,
  ConfirmationBody,
  CreateRoleBody,
  ReviseRoleBody,
  RoleDraftBody,
} from './access.request';
import {
  AccountLookupResponse,
  AssignRolesResponse,
  ClubModeratorDefaultsResponse,
  DeleteRoleResponse,
  PermissionDefinitionResponse,
  ReviseRoleResponse,
  RoleChangePreviewResponse,
  RoleDetailResponse,
  RoleRefResponse,
  TeamMemberResponse,
  UnassignRoleResponse,
} from './access.response';

type AccessErrorCode = (typeof AccessErrors)[keyof typeof AccessErrors];

/**
 * The one place where an error code becomes a status (plan decision 6). Another access code answers 400; a failure
 * that is no access code (a database error's text, say) is unexpected: it is logged and answers 500 `UNEXPECTED_ERROR`.
 */
const STATUS_OF: Partial<Record<AccessErrorCode, HttpStatus>> = {
  [AccessErrors.ROLE_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [AccessErrors.ACCOUNT_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [AccessErrors.ASSIGNMENT_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [AccessErrors.ROLE_VERSION_CONFLICT]: HttpStatus.CONFLICT,
  [AccessErrors.LAST_SUPER_ADMIN]: HttpStatus.CONFLICT,
  [AccessErrors.CANNOT_REMOVE_OWN_SUPER_ADMIN]: HttpStatus.CONFLICT,
  [AccessErrors.SYSTEM_ROLE_NOT_DELETABLE]: HttpStatus.CONFLICT,
};

const isAccessErrorCode = (code: string): code is AccessErrorCode =>
  Object.values<string>(AccessErrors).includes(code);

const ANY_OTHER_ACCESS_CODE = 'Any other access error code';

const ROLE_REF_PARAM = {
  name: 'roleRef',
  description: 'The key of a system role or the id of a team role',
  example: 'moderator',
};

const ACCOUNT_ID_PARAM = {
  name: 'accountId',
  format: 'uuid',
  example: '0b7c1e2a-5f3d-4a8e-9c61-2d4f8e7a1b90',
};

@ApiTags('access')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: ApiErrorResponse,
  description: 'Missing or invalid token',
})
@ApiInternalServerErrorResponse({
  type: ApiErrorResponse,
  description:
    'UNEXPECTED_ERROR: any failure that is no access error code (a database error, say), logged on the server',
})
@RequirePermission('roles.manage')
@Controller('access')
export class AccessController {
  private readonly logger = new Logger(AccessController.name);

  constructor(
    private readonly rolePrisma: RolePrisma,
    private readonly accountRolePrisma: AccountRolePrisma,
    private readonly accessChangePrisma: AccessChangePrisma,
    private readonly clubModeratorDefaultPrisma: ClubModeratorDefaultPrisma,
    private readonly accountDirectory: AccountDirectoryPrisma,
    private readonly prisma: PrismaService,
  ) {}

  @Get('permissions')
  @ApiOperation({
    summary:
      'List the permission catalog with scope, area, flag and club category, in screen order',
  })
  @ApiOkResponse({ type: [PermissionDefinitionResponse] })
  listPermissions(): PermissionDefinitionResponse[] {
    return PERMISSION_CATALOG.map((entry) => ({ ...entry }));
  }

  @Get('roles')
  @ApiOperation({
    summary:
      'List every active role: system roles first, then team roles by name',
  })
  @ApiOkResponse({ type: [RoleDetailResponse] })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: ANY_OTHER_ACCESS_CODE,
  })
  async listRoles(): Promise<RoleDetailResponse[]> {
    return this.unwrap(
      await new ListRoles(this.rolePrisma, this.accountDirectory).execute(),
    );
  }

  @Get('roles/:roleRef')
  @ApiOperation({
    summary: 'Read one active role with its permissions, locks and version',
  })
  @ApiParam(ROLE_REF_PARAM)
  @ApiOkResponse({ type: RoleDetailResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: ANY_OTHER_ACCESS_CODE,
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'ROLE_NOT_FOUND (also for a deleted role)',
  })
  async getRole(
    @Param('roleRef') roleRef: string,
  ): Promise<RoleDetailResponse> {
    return this.unwrap(await this.readRole(roleRef));
  }

  @Post('roles')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Create a team role with a name and a description; permissions come in through its draft',
  })
  @ApiCreatedResponse({ type: RoleRefResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'ROLE_NAME_TOO_SHORT, ROLE_NAME_TOO_LONG, ROLE_DESCRIPTION_TOO_SHORT, ROLE_DESCRIPTION_TOO_LONG',
  })
  async createRole(
    @Body() body: CreateRoleBody,
    @CurrentUser('id') actorId: string,
  ): Promise<RoleRefResponse> {
    const result = await new CreateRole(
      this.rolePrisma,
      this.accessChangePrisma,
      this.prisma,
    ).execute({
      id: randomUUID(),
      actorId,
      name: body?.name,
      description: body?.description,
      now: new Date(),
    });
    return this.unwrap(result);
  }

  @Post('roles/:roleRef/preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Measure what a role draft would change, permission by permission and person by person, without storing it',
  })
  @ApiParam(ROLE_REF_PARAM)
  @ApiOkResponse({ type: RoleChangePreviewResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'ROLE_VERSION_INVALID, PERMISSION_UNKNOWN, CRITICAL_PERMISSION_LOCKED, CRITICAL_PERMISSION_SUPER_ADMIN_ONLY, USER_ROLE_LOCKED, ROLE_NAME_*, ROLE_DESCRIPTION_*',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'ROLE_NOT_FOUND',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'ROLE_VERSION_CONFLICT (details: [the current role, as RoleDetailResponse])',
  })
  async previewRoleChange(
    @Param('roleRef') roleRef: string,
    @Body() body: RoleDraftBody,
  ): Promise<RoleChangePreviewResponse> {
    const result = await new PreviewRoleChange(
      this.rolePrisma,
      this.accountRolePrisma,
      this.accountDirectory,
    ).execute({
      roleRef,
      expectedVersion: body?.expectedVersion,
      draft: {
        name: body?.name,
        description: body?.description,
        permissions: body?.permissions,
      },
    });
    return this.unwrap(result, roleRef);
  }

  @Put('roles/:roleRef')
  @ApiOperation({
    summary: 'Apply a role draft on the version it was made on, and log it',
  })
  @ApiParam(ROLE_REF_PARAM)
  @ApiOkResponse({ type: ReviseRoleResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'CONFIRMATION_REQUIRED, ROLE_VERSION_INVALID, PERMISSION_UNKNOWN, CRITICAL_PERMISSION_LOCKED, CRITICAL_PERMISSION_SUPER_ADMIN_ONLY, USER_ROLE_LOCKED, ACCESS_CHANGE_REASON_TOO_LONG, ROLE_NAME_*, ROLE_DESCRIPTION_*',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'ROLE_NOT_FOUND',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'ROLE_VERSION_CONFLICT (details: [the current role, as RoleDetailResponse])',
  })
  async reviseRole(
    @Param('roleRef') roleRef: string,
    @Body() body: ReviseRoleBody,
    @CurrentUser('id') actorId: string,
  ): Promise<ReviseRoleResponse> {
    const result = await new ReviseRole(
      this.rolePrisma,
      this.accountRolePrisma,
      this.accessChangePrisma,
      this.prisma,
    ).execute({
      roleRef,
      actorId,
      expectedVersion: body?.expectedVersion,
      draft: {
        name: body?.name,
        description: body?.description,
        permissions: body?.permissions,
      },
      confirmed: body?.confirmed,
      reason: body?.reason,
      now: new Date(),
    });
    return this.unwrap(result, roleRef);
  }

  @Delete('roles/:roleRef')
  @ApiOperation({
    summary:
      'Delete a team role and take it from everyone who holds it; answers who lost what',
  })
  @ApiParam(ROLE_REF_PARAM)
  @ApiOkResponse({ type: DeleteRoleResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'CONFIRMATION_REQUIRED, ACCESS_CHANGE_REASON_TOO_LONG',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'ROLE_NOT_FOUND',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'SYSTEM_ROLE_NOT_DELETABLE; ROLE_VERSION_CONFLICT when the role changed meanwhile (details: [the current role])',
  })
  async deleteRole(
    @Param('roleRef') roleRef: string,
    @Body() body: ConfirmationBody,
    @CurrentUser('id') actorId: string,
  ): Promise<DeleteRoleResponse> {
    const result = await new DeleteRole(
      this.rolePrisma,
      this.accountRolePrisma,
      this.accessChangePrisma,
      this.prisma,
    ).execute({
      roleRef,
      actorId,
      confirmed: body?.confirmed,
      reason: body?.reason,
      now: new Date(),
    });
    return this.unwrap(result, roleRef);
  }

  @Get('people')
  @ApiOperation({
    summary:
      'List everyone who holds a role, with each role, who gave it and whether it can be taken away',
  })
  @ApiQuery({
    name: 'search',
    required: false,
    description: 'Part of a name or e-mail; blank lists everyone',
    example: 'ana',
  })
  @ApiOkResponse({ type: [TeamMemberResponse] })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: ANY_OTHER_ACCESS_CODE,
  })
  async listTeam(
    @Query('search') search: string | undefined,
    @CurrentUser('id') actorId: string,
  ): Promise<TeamMemberResponse[]> {
    return this.unwrap(
      await new ListTeam(this.accountRolePrisma, this.accountDirectory).execute(
        { actorId, search },
      ),
    );
  }

  @Get('accounts/lookup')
  @ApiOperation({
    summary:
      'Find the account behind an exact e-mail and the roles it holds now',
  })
  @ApiQuery({
    name: 'email',
    required: true,
    format: 'email',
    example: 'ana.souza@exemplo.com',
  })
  @ApiOkResponse({ type: AccountLookupResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: ANY_OTHER_ACCESS_CODE,
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'ACCOUNT_NOT_FOUND (also for a missing or blank e-mail)',
  })
  async lookUpAccount(
    @Query('email') email: string | undefined,
  ): Promise<AccountLookupResponse> {
    return this.unwrap(
      await new LookUpAccount(
        this.accountDirectory,
        this.accountRolePrisma,
      ).execute({ email }),
    );
  }

  @Post('accounts/:accountId/roles')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Give a person one or more roles (the ones already held are skipped); answers the permissions they end up with',
  })
  @ApiParam(ACCOUNT_ID_PARAM)
  @ApiOkResponse({ type: AssignRolesResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'ROLES_REQUIRED, USER_ROLE_LOCKED, CONFIRMATION_REQUIRED, ACCESS_CHANGE_REASON_TOO_LONG',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'ACCOUNT_NOT_FOUND, ROLE_NOT_FOUND',
  })
  async assignRoles(
    @Param('accountId') accountId: string,
    @Body() body: AssignRolesBody,
    @CurrentUser('id') actorId: string,
  ): Promise<AssignRolesResponse> {
    const result = await new AssignRoles(
      this.rolePrisma,
      this.accountRolePrisma,
      this.accessChangePrisma,
      this.accountDirectory,
      this.prisma,
    ).execute({
      accountId,
      roleRefs: body?.roleRefs,
      actorId,
      confirmed: body?.confirmed,
      reason: body?.reason,
      now: new Date(),
    });
    return this.unwrap(result);
  }

  @Delete('accounts/:accountId/roles/:roleRef')
  @ApiOperation({
    summary:
      'Take a role from a person; answers the permissions they lose and whether they still open the panel',
  })
  @ApiParam(ACCOUNT_ID_PARAM)
  @ApiParam(ROLE_REF_PARAM)
  @ApiOkResponse({ type: UnassignRoleResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'USER_ROLE_LOCKED, CONFIRMATION_REQUIRED, ACCESS_CHANGE_REASON_TOO_LONG',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: 'ROLE_NOT_FOUND, ASSIGNMENT_NOT_FOUND',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'CANNOT_REMOVE_OWN_SUPER_ADMIN, LAST_SUPER_ADMIN',
  })
  async unassignRole(
    @Param('accountId') accountId: string,
    @Param('roleRef') roleRef: string,
    @Body() body: ConfirmationBody,
    @CurrentUser('id') actorId: string,
  ): Promise<UnassignRoleResponse> {
    const result = await new UnassignRole(
      this.rolePrisma,
      this.accountRolePrisma,
      this.accessChangePrisma,
      this.prisma,
    ).execute({
      accountId,
      roleRef,
      actorId,
      confirmed: body?.confirmed,
      reason: body?.reason,
      now: new Date(),
    });
    return this.unwrap(result);
  }

  @Get('club-moderator-defaults')
  @ApiOperation({
    summary:
      'Read which delegable club permissions a new moderator gets, and the ones only the owner has',
  })
  @ApiOkResponse({ type: ClubModeratorDefaultsResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: ANY_OTHER_ACCESS_CODE,
  })
  async getClubModeratorDefaults(): Promise<ClubModeratorDefaultsResponse> {
    return this.unwrap(
      await new GetClubModeratorDefaults(
        this.clubModeratorDefaultPrisma,
      ).execute(),
    );
  }

  @Put('club-moderator-defaults')
  @ApiOperation({
    summary:
      'Switch which delegable club permissions a new moderator gets, and log the change',
  })
  @ApiOkResponse({ type: ClubModeratorDefaultsResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_MODERATOR_DEFAULT_INVALID, PERMISSION_UNKNOWN, PERMISSION_NOT_DELEGABLE, ACCESS_CHANGE_REASON_TOO_LONG',
  })
  async saveClubModeratorDefaults(
    @Body() body: ClubModeratorDefaultsBody,
    @CurrentUser('id') actorId: string,
  ): Promise<ClubModeratorDefaultsResponse> {
    const result = await new SaveClubModeratorDefaults(
      this.clubModeratorDefaultPrisma,
      this.accessChangePrisma,
      this.prisma,
    ).execute({
      actorId,
      enabled: body?.enabled,
      reason: body?.reason,
      now: new Date(),
    });
    return this.unwrap(result);
  }

  private readRole(roleRef: string): Promise<Result<RoleDetailDTO>> {
    return new GetRole(this.rolePrisma, this.accountDirectory).execute({
      roleRef,
    });
  }

  /**
   * The value of a successful result, or the exception for its codes. With the role's ref at hand, a
   * version conflict answers with the role as it is now, so the client can show what changed (decision 5).
   */
  private async unwrap<T>(result: Result<T>, roleRef?: string): Promise<T> {
    if (result.isOk) return result.instance;
    const errors = result.errors ?? [];
    if (
      roleRef !== undefined &&
      errors.includes(AccessErrors.ROLE_VERSION_CONFLICT)
    ) {
      const current = await this.readRole(roleRef);
      if (current.isFailure) throw this.exceptionOf(current.errors ?? []);
      throw new ConflictException({
        message: [AccessErrors.ROLE_VERSION_CONFLICT],
        details: [current.instance],
      });
    }
    throw this.exceptionOf(errors);
  }

  private exceptionOf(errors: string[]): HttpException {
    if (errors.length === 0 || !errors.every(isAccessErrorCode)) {
      return unexpectedError(this.logger, 'Unexpected access failure', errors);
    }
    const status = errors
      .map((code) => STATUS_OF[code])
      .find((found) => found !== undefined);
    if (status === HttpStatus.NOT_FOUND)
      return new NotFoundException({ message: errors });
    if (status === HttpStatus.CONFLICT)
      return new ConflictException({ message: errors });
    return new BadRequestException({ message: errors });
  }
}
