import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiInternalServerErrorResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import {
  CheckClubSlug,
  type ClubDraftSaveDTO,
  ClubErrors,
  ClubSlugResolver,
  ClubStep,
  type ClubStepFields,
  ClubViewAssembler,
  type ClubViewDTO,
  DiscardClubDraft,
  GetCurrentClubDraft,
  PublishClub,
  RemoveClubCover,
  SaveClubDraftStep,
  SetClubCover,
  type SlugAvailabilityDTO,
  StartClubDraft,
} from '@literaclubs/club';
import { IMAGE_MAX_BYTES, MediaErrors } from '@literaclubs/media';
import { PrismaService } from '../../../db/prisma.service';
import { CurrentUser } from '../../../shared/decorators';
import { ApiErrorResponse } from '../../../shared/errors';
import { resolveRequestLocale } from '../../../shared/http';
import { GenresByIdsPrisma } from '../../catalog';
import { MediaImageStore } from '../../media';
import { OpenClubDraftPrisma } from '../provider/club-read.prisma';
import { ClubPrisma } from '../provider/club.prisma';
import { MembershipPrisma } from '../provider/membership.prisma';
import {
  clubExceptionOf,
  ImageTooLargeFilter,
  unwrapClubResult,
} from './club-errors.http';
import {
  ClubCoverUploadBody,
  SaveClubDraftStepBody,
  StartClubDraftBody,
} from './club.request';
import {
  ClubCoverResponse,
  ClubDraftSaveResponse,
  ClubViewResponse,
  PublishClubResponse,
  SlugAvailabilityResponse,
} from './club.response';

/** The part of a multer file the cover route reads. */
export type UploadedCover = { buffer: Buffer };

const STEP_FIELD_ERRORS =
  'CLUB_STEP_INVALID, CLUB_NAME_TOO_SHORT, CLUB_NAME_TOO_LONG, CLUB_DESCRIPTION_TOO_LONG, CLUB_TYPE_INVALID, ' +
  'CLUB_GENRE_LIMIT (details [{ max }]), CLUB_GENRE_DUPLICATE, GENRE_NOT_FOUND, INVALID_ID, INVALID_LANGUAGE_CODE, ' +
  'INVALID_COUNTRY_CODE, INVALID_URL, VIDEO_PROVIDER_UNSUPPORTED, CLUB_CITY_TOO_LONG, CLUB_AUDIENCE_TOO_LONG, ' +
  'CLUB_AGE_RANGE_INVALID, CLUB_FORMAT_INVALID, CLUB_MEETING_CADENCE_INVALID, INVALID_TIME_ZONE, ' +
  'CLUB_VISIBILITY_INVALID, CLUB_JOIN_POLICY_INVALID, CLUB_MEMBER_LIMIT_INVALID, CLUB_RULES_TOO_LONG, CLUB_SLUG_INVALID';

@ApiTags('club')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: ApiErrorResponse,
  description: 'Missing or invalid token',
})
@ApiInternalServerErrorResponse({
  type: ApiErrorResponse,
  description:
    'UNEXPECTED_ERROR: any failure that is no club error code (a database error, say), logged on the server',
})
@Controller('clubs')
export class ClubDraftsController {
  private readonly logger = new Logger(ClubDraftsController.name);
  private readonly clock = () => new Date();

  constructor(
    private readonly clubs: ClubPrisma,
    private readonly memberships: MembershipPrisma,
    private readonly openDrafts: OpenClubDraftPrisma,
    private readonly genres: GenresByIdsPrisma,
    private readonly transactions: PrismaService,
    private readonly images: MediaImageStore,
    private readonly views: ClubViewAssembler,
  ) {}

  @Post('drafts')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Start the signed-in person only open club draft from its name; the address follows the name when free',
  })
  @ApiCreatedResponse({
    type: ClubDraftSaveResponse,
    description:
      'The draft; slugConflict is set (and draft.slug null) when the address the name gives is taken or reserved',
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'CLUB_NAME_TOO_SHORT, CLUB_NAME_TOO_LONG',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_DRAFT_EXISTS: the person already has an open draft (load it with GET /clubs/drafts/current)',
  })
  async startDraft(
    @Body() body: StartClubDraftBody,
    @CurrentUser('id') userId: string,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<ClubDraftSaveDTO> {
    const locale = resolveRequestLocale(acceptLanguage);
    const result = await new StartClubDraft(
      this.clubs,
      this.slugResolver(),
      this.views,
      this.clock,
    ).execute({ userId, name: body?.name, locale });
    return unwrapClubResult(this.logger, result);
  }

  @Get('drafts/current')
  @ApiOperation({ summary: 'The signed-in person open club draft, if any' })
  @ApiOkResponse({ type: ClubViewResponse })
  @ApiNoContentResponse({ description: 'The person has no open draft' })
  async currentDraft(
    @CurrentUser('id') userId: string,
    @Res({ passthrough: true }) res: Response,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<ClubViewDTO | undefined> {
    const locale = resolveRequestLocale(acceptLanguage);
    const result = await new GetCurrentClubDraft(
      this.openDrafts,
      this.views,
    ).execute({ userId, locale });
    const draft = unwrapClubResult(this.logger, result);
    if (draft === null) {
      res.status(HttpStatus.NO_CONTENT);
      return undefined;
    }
    return draft;
  }

  @Patch('drafts/:id/steps/:step')
  @ApiOperation({
    summary:
      'Save one wizard step of the signed-in person draft; a slug conflict never refuses the save',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiParam({ name: 'step', enum: ClubStep, enumName: 'ClubStep' })
  @ApiOkResponse({
    type: ClubDraftSaveResponse,
    description:
      'The saved draft; slugConflict is set when the address asked for (identity step) is taken or reserved',
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: STEP_FIELD_ERRORS,
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_NOT_FOUND (also for an id that is no uuid, a discarded draft or one of another person)',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_NOT_DRAFT: the club is already published; CLUB_SLUG_TAKEN: another club took the address at the same moment',
  })
  async saveStep(
    @Param('id') clubId: string,
    @Param('step') step: string,
    @Body() body: SaveClubDraftStepBody,
    @CurrentUser('id') userId: string,
    @Headers('accept-language') acceptLanguage?: string,
  ): Promise<ClubDraftSaveDTO> {
    const locale = resolveRequestLocale(acceptLanguage);
    const { advance, slug, ...fields } = body ?? {};
    const changes: ClubStepFields = fields;
    const result = await new SaveClubDraftStep(
      this.clubs,
      this.genres,
      this.slugResolver(),
      this.views,
      locale,
      this.clock,
    ).execute({ userId, clubId, step, advance, slug, changes, locale });
    return unwrapClubResult(this.logger, result);
  }

  @Post('drafts/:id/publish')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Publish the signed-in person complete draft and make them its owner',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiOkResponse({ type: PublishClubResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_INCOMPLETE: details [{ fields }] lists the required fields still empty',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_NOT_FOUND (also for an id that is no uuid, a discarded draft or one of another person)',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_NOT_DRAFT: already published; CLUB_SLUG_TAKEN: another club took the address',
  })
  async publish(
    @Param('id') clubId: string,
    @CurrentUser('id') userId: string,
  ): Promise<PublishClubResponse> {
    const result = await new PublishClub(
      this.clubs,
      this.memberships,
      this.transactions,
      this.clock,
    ).execute({ userId, clubId });
    const output = unwrapClubResult(this.logger, result);
    if (output.outcome === 'incomplete') {
      throw clubExceptionOf(
        this.logger,
        [ClubErrors.CLUB_INCOMPLETE],
        [{ fields: output.missingFields }],
      );
    }
    return { slug: output.slug };
  }

  @Delete('drafts/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Discard the signed-in person draft and remove its cover',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiNoContentResponse({ description: 'Draft discarded, empty body' })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_NOT_FOUND (also for an id that is no uuid, a discarded draft or one of another person)',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'CLUB_NOT_DRAFT: a published club is not discarded here',
  })
  async discard(
    @Param('id') clubId: string,
    @CurrentUser('id') userId: string,
  ): Promise<void> {
    const result = await new DiscardClubDraft(
      this.clubs,
      this.images,
      this.clock,
    ).execute({ userId, clubId });
    const output = unwrapClubResult(this.logger, result);
    this.warnOrphaned(output.orphanedMediaId, clubId);
  }

  @Post(':id/cover')
  @HttpCode(HttpStatus.OK)
  @UseFilters(ImageTooLargeFilter)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: IMAGE_MAX_BYTES },
    }),
  )
  @ApiOperation({
    summary:
      'Upload the cover of the signed-in person draft (JPG or PNG, landscape), replacing the previous one',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: ClubCoverUploadBody })
  @ApiOkResponse({ type: ClubCoverResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'IMAGE_INVALID_TYPE (also for a missing file), IMAGE_NOT_LANDSCAPE, IMAGE_TOO_LARGE (details [{ maxBytes, actualBytes }], ' +
      'or [{ maxBytes }] when the upload was cut)',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_NOT_FOUND (also for an id that is no uuid, a discarded draft or one of another person)',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'CLUB_NOT_DRAFT: a published club cover is not changed here',
  })
  async setCover(
    @Param('id') clubId: string,
    @UploadedFile() file: UploadedCover | undefined,
    @CurrentUser('id') userId: string,
  ): Promise<ClubCoverResponse> {
    if (file?.buffer === undefined) {
      throw clubExceptionOf(this.logger, [MediaErrors.IMAGE_INVALID_TYPE]);
    }
    const bytes = new Uint8Array(file.buffer);
    const result = await new SetClubCover(
      this.clubs,
      this.images,
      this.clock,
    ).execute({ userId, clubId, bytes });
    if (result.isFailure) {
      const errors = result.errors ?? [];
      const details = errors.includes(MediaErrors.IMAGE_TOO_LARGE)
        ? [{ maxBytes: IMAGE_MAX_BYTES, actualBytes: bytes.byteLength }]
        : undefined;
      throw clubExceptionOf(this.logger, errors, details);
    }
    const { coverMediaId, coverUrl, orphanedMediaId } = result.instance;
    this.warnOrphaned(orphanedMediaId, clubId);
    return { coverMediaId, coverUrl };
  }

  @Delete(':id/cover')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove the cover of the signed-in person draft',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiNoContentResponse({
    description: 'Cover removed (or there was none), empty body',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_NOT_FOUND (also for an id that is no uuid, a discarded draft or one of another person)',
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: 'CLUB_NOT_DRAFT: a published club cover is not changed here',
  })
  async removeCover(
    @Param('id') clubId: string,
    @CurrentUser('id') userId: string,
  ): Promise<void> {
    const result = await new RemoveClubCover(
      this.clubs,
      this.images,
      this.clock,
    ).execute({ userId, clubId });
    const output = unwrapClubResult(this.logger, result);
    this.warnOrphaned(output.orphanedMediaId, clubId);
  }

  @Get('slug-availability')
  @ApiOperation({
    summary:
      'Whether a club address is free for the signed-in person (their own draft holding it counts as free)',
  })
  @ApiQuery({ name: 'slug', example: 'leitores-de-domingo' })
  @ApiOkResponse({ type: SlugAvailabilityResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'CLUB_SLUG_INVALID',
  })
  async slugAvailability(
    @Query('slug') slug: string,
    @CurrentUser('id') userId: string,
  ): Promise<SlugAvailabilityDTO> {
    const result = await new CheckClubSlug(
      this.clubs,
      this.slugResolver(),
    ).execute({ userId, slug });
    return unwrapClubResult(this.logger, result);
  }

  private slugResolver(): ClubSlugResolver {
    return new ClubSlugResolver(this.clubs);
  }

  /** A media file whose removal failed stays for a later cleanup; the answer does not change. */
  private warnOrphaned(mediaId: string | null, clubId: string): void {
    if (mediaId !== null) {
      this.logger.warn(
        `Orphaned club cover media ${mediaId} left by club ${clubId}`,
      );
    }
  }
}
