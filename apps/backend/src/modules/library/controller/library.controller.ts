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
import { LibraryExampleResponse } from './library.response';

@ApiTags('library')
@ApiBearerAuth()
@Controller('library')
export class LibraryController {
  @Get()
  @ApiOperation({ summary: 'Check that the library module answers' })
  @ApiOkResponse({ type: LibraryExampleResponse })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  getExample(): LibraryExampleResponse {
    return {
      module: 'library',
      message: 'library endpoint is working',
    };
  }
}
