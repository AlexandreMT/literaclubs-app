import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiForbiddenResponse } from '@nestjs/swagger';
import type { PlatformPermission } from '@literaclubs/shared';
import { ApiErrorResponse } from '../../../shared/errors/api-error.response';
import { PermissionGuard } from './permission.guard';
import { REQUIRED_PERMISSIONS } from './required-permissions.constant';

export { REQUIRED_PERMISSIONS };

/**
 * Locks a route (or every route of a controller) behind platform permissions; with several keys, all
 * of them are required. It brings its own `PermissionGuard`, which runs after the global `JwtGuard`,
 * and documents the 403, so a controller never writes `@UseGuards` for it.
 */
export function RequirePermission(
  ...permissions: [PlatformPermission, ...PlatformPermission[]]
): MethodDecorator & ClassDecorator {
  return applyDecorators(
    SetMetadata(REQUIRED_PERMISSIONS, permissions),
    UseGuards(PermissionGuard),
    ApiForbiddenResponse({
      type: ApiErrorResponse,
      description: 'FORBIDDEN (details: [{ permission }])',
    }),
  );
}
