import {
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { AccessErrors, type TeamAssignmentDTO } from '@literaclubs/access';
import { type PlatformPermission, Result } from '@literaclubs/shared';
import { PrismaService } from '../../../../../db/prisma.service';
import { AccountDirectoryPrisma } from '../../../../account/provider/account-directory.prisma';
import { AccessPrisma } from '../../../provider/access.prisma';
import { AccessChangePrisma } from '../../../provider/access-change.prisma';
import { AccountRolePrisma } from '../../../provider/account-role.prisma';
import { ClubModeratorDefaultPrisma } from '../../../provider/club-moderator-default.prisma';
import { RolePrisma } from '../../../provider/role.prisma';
import { AccessController } from '../../access.controller';
import { AssignRolesBody } from '../../access.request';
import { MeAccessController } from '../../me-access.controller';

const ACTOR = '00000000-0000-4000-8000-000000000001';
const ACCOUNT = '00000000-0000-4000-8000-000000000002';
const RAW_PRISMA_TEXT =
  '\nInvalid `prisma.accountRole.findMany()` invocation: connection refused';

const controllerWith = (
  accountRoles: Partial<AccountRolePrisma>,
): AccessController =>
  new AccessController(
    {} as RolePrisma,
    accountRoles as AccountRolePrisma,
    {} as AccessChangePrisma,
    {} as ClubModeratorDefaultPrisma,
    {} as AccountDirectoryPrisma,
    {} as PrismaService,
  );

describe('access controllers: unexpected failures', () => {
  let logError: jest.SpyInstance;

  beforeEach(() => {
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  test('a failure that is no access code answers a logged 500 with UNEXPECTED_ERROR, never the raw text', async () => {
    const list = jest
      .fn<Promise<Result<TeamAssignmentDTO[]>>, []>()
      .mockResolvedValue(Result.fail(RAW_PRISMA_TEXT));
    const attempt = controllerWith({ list }).listTeam(undefined, ACTOR);

    await expect(attempt).rejects.toBeInstanceOf(InternalServerErrorException);
    await expect(attempt).rejects.toMatchObject({
      response: { message: ['UNEXPECTED_ERROR'] },
    });
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
  });

  test('an access code without a status of its own still answers 400 with the code', async () => {
    const attempt = controllerWith({}).assignRoles(
      ACCOUNT,
      { roleRefs: 'moderator' } as unknown as AssignRolesBody,
      ACTOR,
    );

    await expect(attempt).rejects.toBeInstanceOf(BadRequestException);
    await expect(attempt).rejects.toMatchObject({
      response: { message: [AccessErrors.ROLES_REQUIRED] },
    });
    expect(logError).not.toHaveBeenCalled();
  });

  test('GET /me/access answers the same logged 500 when the permissions cannot be read', async () => {
    const platformPermissionsOf = jest
      .fn<Promise<Result<PlatformPermission[]>>, [string]>()
      .mockResolvedValue(Result.fail(RAW_PRISMA_TEXT));
    const controller = new MeAccessController({
      platformPermissionsOf,
    } as Pick<AccessPrisma, 'platformPermissionsOf'> as AccessPrisma);
    const attempt = controller.myAccess({
      id: ACTOR,
      name: 'Ana Souza',
      email: 'ana@exemplo.com',
    });

    await expect(attempt).rejects.toMatchObject({
      status: 500,
      response: { message: ['UNEXPECTED_ERROR'] },
    });
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
  });
});
