import {
  ExecutionContext,
  ForbiddenException,
  InternalServerErrorException,
  Logger,
  SetMetadata,
} from '@nestjs/common';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { PlatformPermission, Result } from '@literaclubs/shared';
import { AccessPrisma } from '../../../provider/access.prisma';
import { PermissionGuard } from '../../permission.guard';
import {
  REQUIRED_PERMISSIONS,
  RequirePermission,
} from '../../require-permission.decorator';

const ACCOUNT_ID = '00000000-0000-4000-8000-000000000001';
const USER = { id: ACCOUNT_ID, name: 'Ana Souza', email: 'ana@exemplo.com' };

class RolesController {
  @RequirePermission('roles.manage')
  list(this: void): void {}

  @RequirePermission('metrics.view', 'audit.view')
  report(this: void): void {}
}

@RequirePermission('roles.manage')
class LockedController {
  open(this: void): void {}
}

describe('PermissionGuard', () => {
  let platformPermissionsOf: jest.Mock<
    Promise<Result<PlatformPermission[]>>,
    [string]
  >;
  let guard: PermissionGuard;

  const contextOf = (
    controller: new () => object,
    handler: () => void,
    user: typeof USER | null = USER,
  ): ExecutionContext =>
    new ExecutionContextHost(
      [{ user: user ?? undefined }, {}, () => undefined],
      controller,
      handler,
    );

  /** A route that requires `required` (no metadata when undefined), asked by an account that holds `held`. */
  const ctx = (
    required: PlatformPermission[] | undefined,
    held: PlatformPermission[],
  ): ExecutionContext => {
    platformPermissionsOf.mockResolvedValue(Result.ok(held));
    const handler = (): void => undefined;
    if (required) SetMetadata(REQUIRED_PERMISSIONS, required)(handler);
    return contextOf(class OpenController {}, handler);
  };

  const ctxWithFailingQuery = (
    required: PlatformPermission[],
  ): ExecutionContext => {
    platformPermissionsOf.mockResolvedValue(Result.fail('connection refused'));
    const handler = (): void => undefined;
    SetMetadata(REQUIRED_PERMISSIONS, required)(handler);
    return contextOf(class OpenController {}, handler);
  };

  beforeEach(() => {
    platformPermissionsOf = jest.fn();
    guard = new PermissionGuard(new Reflector(), {
      platformPermissionsOf,
    } as Pick<AccessPrisma, 'platformPermissionsOf'> as AccessPrisma);
  });

  test('a route without the decorator passes', async () => {
    expect(await guard.canActivate(ctx(undefined, []))).toBe(true);
    expect(platformPermissionsOf).not.toHaveBeenCalled();
  });

  test('a missing permission answers FORBIDDEN with the permission', async () => {
    const attempt = guard.canActivate(ctx(['roles.manage'], ['metrics.view']));
    await expect(attempt).rejects.toBeInstanceOf(ForbiddenException);
    await expect(attempt).rejects.toMatchObject({
      response: {
        message: ['FORBIDDEN'],
        details: [{ permission: 'roles.manage' }],
      },
    });
    expect(platformPermissionsOf).toHaveBeenCalledWith(ACCOUNT_ID);
  });

  test('every listed permission is required', async () => {
    await expect(
      guard.canActivate(ctx(['metrics.view', 'audit.view'], ['metrics.view'])),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(
      await guard.canActivate(
        ctx(['metrics.view', 'audit.view'], ['metrics.view', 'audit.view']),
      ),
    ).toBe(true);
  });

  test('the first missing permission, in the order listed, goes in the details', async () => {
    await expect(
      guard.canActivate(ctx(['metrics.view', 'audit.view'], [])),
    ).rejects.toMatchObject({
      response: { details: [{ permission: 'metrics.view' }] },
    });
  });

  test('a failing query does not let the request through: a logged 500 with UNEXPECTED_ERROR', async () => {
    const logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const attempt = guard.canActivate(ctxWithFailingQuery(['roles.manage']));
    await expect(attempt).rejects.toBeInstanceOf(InternalServerErrorException);
    await expect(attempt).rejects.toMatchObject({
      response: { message: ['UNEXPECTED_ERROR'] },
    });
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
    logError.mockRestore();
  });

  test('a request without a user is refused', async () => {
    const handler = (): void => undefined;
    SetMetadata(REQUIRED_PERMISSIONS, ['roles.manage'])(handler);
    await expect(
      guard.canActivate(contextOf(class OpenController {}, handler, null)),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(platformPermissionsOf).not.toHaveBeenCalled();
  });

  test('@RequirePermission stores the keys and brings the guard along', async () => {
    const reflector = new Reflector();
    expect(
      reflector.get(REQUIRED_PERMISSIONS, RolesController.prototype.report),
    ).toEqual(['metrics.view', 'audit.view']);
    expect(
      Reflect.getMetadata(GUARDS_METADATA, RolesController.prototype.list),
    ).toEqual([PermissionGuard]);

    platformPermissionsOf.mockResolvedValue(Result.ok(['metrics.view']));
    await expect(
      guard.canActivate(
        contextOf(RolesController, RolesController.prototype.list),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  test('a class-level @RequirePermission locks every route of the controller', async () => {
    platformPermissionsOf.mockResolvedValue(Result.ok([]));
    await expect(
      guard.canActivate(
        contextOf(LockedController, LockedController.prototype.open),
      ),
    ).rejects.toMatchObject({
      response: { details: [{ permission: 'roles.manage' }] },
    });
  });
});
