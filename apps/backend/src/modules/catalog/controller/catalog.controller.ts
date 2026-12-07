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
import { CatalogExampleResponse } from './catalog.response';

@ApiTags('catalog')
@ApiBearerAuth()
@Controller('catalog')
export class CatalogController {
  @Get()
  @ApiOperation({ summary: 'Check that the catalog module answers' })
  @ApiOkResponse({ type: CatalogExampleResponse })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description: 'Unexpected error',
  })
  getExample(): CatalogExampleResponse {
    return {
      module: 'catalog',
      message: 'catalog endpoint is working',
    };
  }
}
