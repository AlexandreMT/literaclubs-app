import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AccessErrors } from '@literaclubs/access';
import type {
  AuthenticatedUser,
  PlatformPermission,
} from '@literaclubs/shared';
import { AccessPrisma } from '../provider/access.prisma';
import { REQUIRED_PERMISSIONS } from './required-permissions.constant';

/**
 * Lets a request through only when the account holds every permission `@RequirePermission` lists
 * (on the handler and on its controller). The permissions are read from the database on every
 * request, never from the token nor from a cache, so a removed role stops counting at once.
 */
@Injectable()
export class PermissionGuard implements CanActivate {
  private readonly logger = new Logger(PermissionGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly access: AccessPrisma,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndMerge<PlatformPermission[]>(
      REQUIRED_PERMISSIONS,
      [context.getHandler(), context.getClass()],
    );
    if (required.length === 0) return true;

    const user = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedUser }>().user;
    if (!user) throw this.forbidden(required[0]);

    const held = await this.access.platformPermissionsOf(user.id);
    if (held.isFailure) {
      this.logger.error(
        `Could not read the permissions of ${user.id}: ${held.errors.join(', ')}`,
      );
      throw new InternalServerErrorException();
    }

    const missing = required.find(
      (permission) => !held.instance.includes(permission),
    );
    if (missing) throw this.forbidden(missing);
    return true;
  }

  private forbidden(permission: PlatformPermission): ForbiddenException {
    return new ForbiddenException({
      message: [AccessErrors.FORBIDDEN],
      details: [{ permission }],
    });
  }
}
