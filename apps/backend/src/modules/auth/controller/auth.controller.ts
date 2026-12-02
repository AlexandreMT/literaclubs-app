import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiInternalServerErrorResponse, ApiOkResponse, ApiOperation, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { ApiErrorResponse } from '../../../shared/errors';
import { AuthExampleResponse } from './auth.response';

@ApiTags('auth')
@ApiBearerAuth()
@Controller('auth')
export class AuthController {
  @Get()
  @ApiOperation({ summary: 'Check that the auth module answers' })
  @ApiOkResponse({ type: AuthExampleResponse })
  @ApiUnauthorizedResponse({ type: ApiErrorResponse, description: 'Missing or invalid token' })
  @ApiInternalServerErrorResponse({ type: ApiErrorResponse, description: 'Unexpected error' })
  getExample(): AuthExampleResponse {
    return {
      module: 'auth',
      message: 'auth endpoint is working',
    };
  }
}
