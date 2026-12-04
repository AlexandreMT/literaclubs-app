import { Controller, Get, Logger } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '@literaclubs/shared';
import { CurrentUser } from '../../../shared/decorators';
import { ApiErrorResponse, unexpectedError } from '../../../shared/errors';
import { AccessPrisma } from '../provider/access.prisma';
import { MyAccessResponse } from './access.response';

@ApiTags('access')
@ApiBearerAuth()
@Controller('me')
export class MeAccessController {
  private readonly logger = new Logger(MeAccessController.name);

  constructor(private readonly access: AccessPrisma) {}

  @Get('access')
  @ApiOperation({
    summary:
      'List the platform permissions the signed-in account holds, read from its roles on every request',
  })
  @ApiOkResponse({ type: MyAccessResponse })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description:
      'UNEXPECTED_ERROR: any unexpected failure, a failed read of the permissions included (logged on the server)',
  })
  async myAccess(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<MyAccessResponse> {
    const result = await this.access.platformPermissionsOf(user.id);
    if (result.isFailure) {
      throw unexpectedError(
        this.logger,
        `Could not read the permissions of ${user.id}`,
        result.errors,
      );
    }
    return { platform: result.instance };
  }
}
