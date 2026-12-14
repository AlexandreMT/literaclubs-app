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
import { ClubExampleResponse } from './club.response';

@ApiTags('club')
@ApiBearerAuth()
@Controller('club')
export class ClubController {
  @Get()
  @ApiOperation({ summary: 'Check that the club module answers' })
  @ApiOkResponse({ type: ClubExampleResponse })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  getExample(): ClubExampleResponse {
    return {
      module: 'club',
      message: 'club endpoint is working',
    };
  }
}
