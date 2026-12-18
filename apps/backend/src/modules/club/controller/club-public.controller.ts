import { Controller, Get, Headers, Logger, Param } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiInternalServerErrorResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import {
  ClubViewAssembler,
  type ClubViewDTO,
  GetClubBySlug,
} from '@literaclubs/club';
import { CurrentUser, OptionalAuth } from '../../../shared/decorators';
import { ApiErrorResponse } from '../../../shared/errors';
import { resolveRequestLocale } from '../../../shared/http';
import { ClubBySlugPrisma } from '../provider/club-read.prisma';
import { unwrapClubResult } from './club-errors.http';
import { ClubViewResponse } from './club.response';

/**
 * The club page, open to anyone. Registered after `ClubDraftsController` so its static paths
 * (`/clubs/drafts/...`, `/clubs/slug-availability`) win over `/clubs/:slug`.
 */
@ApiTags('club')
@ApiBearerAuth()
@Controller('clubs')
export class ClubPublicController {
  private readonly logger = new Logger(ClubPublicController.name);

  constructor(
    private readonly clubs: ClubBySlugPrisma,
    private readonly views: ClubViewAssembler,
  ) {}

  @Get(':slug')
  @OptionalAuth()
  @ApiOperation({
    summary:
      'A club by its address; a draft shows only to its creator (the token is optional)',
  })
  @ApiParam({ name: 'slug', example: 'leitores-de-domingo' })
  @ApiOkResponse({ type: ClubViewResponse })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_NOT_FOUND (also for an invalid address, a discarded club or another person draft)',
  })
  @ApiInternalServerErrorResponse({
    type: ApiErrorResponse,
    description:
      'UNEXPECTED_ERROR: any failure that is no club error code (a database error, say), logged on the server',
  })
  async bySlug(
    @Param('slug') slug: string,
    @CurrentUser('id') viewerId: string | undefined,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<ClubViewDTO> {
    const result = await new GetClubBySlug(this.clubs, this.views).execute({
      slug,
      viewerId: viewerId ?? null,
      locale: resolveRequestLocale(acceptLanguage),
    });
    return unwrapClubResult(this.logger, result);
  }
}
