import { Controller, Get } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiInternalServerErrorResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ApiErrorResponse } from '../../../shared/errors';
import { GamificationExampleResponse } from './gamification.response';

@ApiTags('gamification')
@ApiBearerAuth()
@Controller('gamification')
export class GamificationController {
  @Get()
  @ApiOperation({ summary: 'Check that the gamification module answers' })
  @ApiOkResponse({ type: GamificationExampleResponse })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  getExample(): GamificationExampleResponse {
    return {
      module: 'gamification',
      message: 'gamification endpoint is working',
    };
  }
}
