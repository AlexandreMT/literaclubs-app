import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  Patch,
  Post,
  Put,
  Query,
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
  ApiForbiddenResponse,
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
import { memoryStorage } from 'multer';
import {
  AddClubReadingMaterial,
  ChangeClubReadingBook,
  ClubErrors,
  ClubReadingAccess,
  type ClubReadingViewDTO,
  ClubReadingViewAssembler,
  ConcludeClubReading,
  type CurrentClubReadingsDTO,
  GetClubReading,
  GetClubReadingMaterialDownload,
  ListCurrentClubReadings,
  RemoveClubReading,
  RemoveClubReadingMaterial,
  RemoveClubReadingStage,
  SaveClubReadingStage,
  type ScheduleRejection,
  StartClubReading,
} from '@literaclubs/club';
import { DOCUMENT_MAX_BYTES, MediaErrors } from '@literaclubs/media';
import type { Result } from '@literaclubs/shared';
import { CurrentUser, OptionalAuth } from '../../../shared/decorators';
import { ApiErrorResponse } from '../../../shared/errors';
import { InProcessEventBus } from '../../../shared/events';
import { WorkEditionsPrisma, WorkSummariesPrisma } from '../../catalog';
import { MediaDocumentStore } from '../../media';
import {
  ClubReadingBySlugPrisma,
  CurrentClubReadingsPrisma,
} from '../provider/club-reading-read.prisma';
import { ClubReadingPrisma } from '../provider/club-reading.prisma';
import {
  clubExceptionOf,
  DocumentTooLargeFilter,
  unwrapClubResult,
} from './club-errors.http';
import {
  AddClubReadingMaterialBody,
  ChangeClubReadingBookBody,
  SaveClubReadingStageBody,
  StartClubReadingBody,
} from './club-reading.request';
import {
  AddClubReadingMaterialResponse,
  ClubReadingMaterialDownloadResponse,
  ClubReadingViewResponse,
  CurrentClubReadingsResponse,
  SaveClubReadingStageResponse,
  StartClubReadingResponse,
} from './club-reading.response';

/** The part of a multer file the material route reads. */
export type UploadedMaterialFile = { buffer: Buffer };

const CLUB_SLUG_PARAM = { name: 'slug', example: 'leitores-de-domingo' };
const READING_SLUG_PARAM = { name: 'readingSlug', example: 'dom-casmurro' };

const NOT_FOUND =
  'CLUB_NOT_FOUND (also for a draft club), CLUB_READING_NOT_FOUND (also for a private club the person is no active member of)';
const FORBIDDEN =
  'CLUB_READING_FORBIDDEN: the person is no active member holding club.readings.manage';
const STALE_CONFLICT =
  'CLUB_READING_CONFLICT: the reading was saved since the expectedUpdatedAt sent (or that value is missing or ' +
  'malformed), or someone saved it meanwhile';
const NO_INPUT_ERRORS =
  'No input error of its own: every invalid address or id answers 404';
const SCHEDULE_ERRORS =
  'CLUB_READING_DISCUSSION_INVALID, CLUB_READING_STARTS_ON_INVALID, INVALID_TIME_ZONE; a broken schedule rule answers ' +
  'its code with details [{ stage, ... }]: CLUB_READING_PAGES_INVALID, CLUB_READING_PAGE_BEYOND_END (totalPages), ' +
  'CLUB_READING_STAGE_OVERLAP (previousStage, previousPageTo), CLUB_READING_STAGE_OVERLAP_NEXT (nextStage, nextPageFrom), ' +
  'CLUB_READING_CHAPTERS_INVALID, CLUB_READING_CHAPTER_OVERLAP (otherStage), ' +
  'CLUB_READING_DISCUSSION_OUT_OF_ORDER (neighborStage, neighborDate, mustBe)';

/** A club's readings: the list, the page, the schedule, the materials and the conclusion. */
@ApiTags('club')
@ApiBearerAuth()
@ApiInternalServerErrorResponse({
  type: ApiErrorResponse,
  description:
    'UNEXPECTED_ERROR: any failure that is no club error code (a database error, say), logged on the server',
})
@Controller('clubs/:slug/readings')
export class ClubReadingsController {
  private readonly logger = new Logger(ClubReadingsController.name);
  private readonly clock = () => new Date();

  constructor(
    private readonly access: ClubReadingAccess,
    private readonly readings: ClubReadingPrisma,
    private readonly readingBySlug: ClubReadingBySlugPrisma,
    private readonly currentReadings: CurrentClubReadingsPrisma,
    private readonly views: ClubReadingViewAssembler,
    private readonly works: WorkSummariesPrisma,
    private readonly editions: WorkEditionsPrisma,
    private readonly documents: MediaDocumentStore,
    private readonly events: InProcessEventBus,
  ) {}

  // Declared before `:readingSlug`, which would otherwise take `current`.
  @Get('current')
  @OptionalAuth()
  @ApiOperation({
    summary:
      'The club readings not yet concluded, soonest discussion first (the token is optional)',
  })
  @ApiParam(CLUB_SLUG_PARAM)
  @ApiOkResponse({ type: CurrentClubReadingsResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: NO_INPUT_ERRORS,
  })
  @ApiNotFoundResponse({ type: ApiErrorResponse, description: NOT_FOUND })
  async current(
    @Param('slug') clubSlug: string,
    @CurrentUser('id') viewerId: string | undefined,
  ): Promise<CurrentClubReadingsDTO> {
    const result = await new ListCurrentClubReadings(
      this.access,
      this.currentReadings,
      this.views,
      this.clock,
    ).execute({ clubSlug, viewerId: viewerId ?? null });
    return unwrapClubResult(this.logger, result);
  }

  @Get(':readingSlug')
  @OptionalAuth()
  @ApiOperation({
    summary:
      'A reading page as the viewer may see it; stage materials stay hidden from members until their stage starts (the token is optional)',
  })
  @ApiParam(CLUB_SLUG_PARAM)
  @ApiParam(READING_SLUG_PARAM)
  @ApiOkResponse({ type: ClubReadingViewResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: NO_INPUT_ERRORS,
  })
  @ApiNotFoundResponse({ type: ApiErrorResponse, description: NOT_FOUND })
  async bySlug(
    @Param('slug') clubSlug: string,
    @Param('readingSlug') readingSlug: string,
    @CurrentUser('id') viewerId: string | undefined,
  ): Promise<ClubReadingViewDTO> {
    const result = await new GetClubReading(
      this.access,
      this.readingBySlug,
      this.views,
      this.clock,
    ).execute({ clubSlug, readingSlug, viewerId: viewerId ?? null });
    return unwrapClubResult(this.logger, result);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary:
      'Start a reading, already published, under an address made from the book title',
  })
  @ApiParam(CLUB_SLUG_PARAM)
  @ApiCreatedResponse({ type: StartClubReadingResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: `CLUB_READING_BOOK_NOT_FOUND, ${SCHEDULE_ERRORS}`,
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiForbiddenResponse({ type: ApiErrorResponse, description: FORBIDDEN })
  @ApiNotFoundResponse({ type: ApiErrorResponse, description: NOT_FOUND })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_READING_SLUG_TAKEN: no free address is left for this title',
  })
  async start(
    @Param('slug') clubSlug: string,
    @Body() body: StartClubReadingBody,
    @CurrentUser('id') userId: string,
  ): Promise<StartClubReadingResponse> {
    const result = await new StartClubReading(
      this.access,
      this.readings,
      this.editions,
      this.works,
      this.events,
      this.clock,
    ).execute({
      userId,
      clubSlug,
      workId: body?.workId,
      editionId: body?.editionId,
      startsOn: body?.startsOn,
      firstStage: body?.firstStage,
    });
    const output = this.scheduled(result);
    return { slug: output.slug };
  }

  @Put(':readingSlug/book')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Change the book of a reading that has not started; the reading keeps its address',
  })
  @ApiParam(CLUB_SLUG_PARAM)
  @ApiParam(READING_SLUG_PARAM)
  @ApiNoContentResponse({ description: 'Book changed, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_READING_BOOK_NOT_FOUND, CLUB_READING_PAGES_INVALID, CLUB_READING_PAGE_BEYOND_END (details [{ stage, totalPages }])',
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiForbiddenResponse({ type: ApiErrorResponse, description: FORBIDDEN })
  @ApiNotFoundResponse({ type: ApiErrorResponse, description: NOT_FOUND })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: `CLUB_READING_NOT_SCHEDULED: the reading already started; CLUB_READING_CONCLUDED; ${STALE_CONFLICT}`,
  })
  async changeBook(
    @Param('slug') clubSlug: string,
    @Param('readingSlug') readingSlug: string,
    @Body() body: ChangeClubReadingBookBody,
    @CurrentUser('id') userId: string,
  ): Promise<void> {
    const result = await new ChangeClubReadingBook(
      this.access,
      this.readings,
      this.editions,
      this.clock,
    ).execute({
      userId,
      clubSlug,
      readingSlug,
      workId: body?.workId,
      editionId: body?.editionId,
      expectedUpdatedAt: body?.expectedUpdatedAt,
    });
    this.scheduled(result);
  }

  @Post(':readingSlug/stages')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Append a stage at the end of the reading' })
  @ApiParam(CLUB_SLUG_PARAM)
  @ApiParam(READING_SLUG_PARAM)
  @ApiCreatedResponse({ type: SaveClubReadingStageResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: `${SCHEDULE_ERRORS} (startsOn is refused here)`,
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiForbiddenResponse({ type: ApiErrorResponse, description: FORBIDDEN })
  @ApiNotFoundResponse({ type: ApiErrorResponse, description: NOT_FOUND })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: `CLUB_READING_CONCLUDED; ${STALE_CONFLICT}`,
  })
  async addStage(
    @Param('slug') clubSlug: string,
    @Param('readingSlug') readingSlug: string,
    @Body() body: SaveClubReadingStageBody,
    @CurrentUser('id') userId: string,
  ): Promise<SaveClubReadingStageResponse> {
    return this.saveStage(clubSlug, readingSlug, undefined, body, userId);
  }

  @Patch(':readingSlug/stages/:stageId')
  @ApiOperation({
    summary: 'Rewrite a stage; stage 1 may also move the start of the reading',
  })
  @ApiParam(CLUB_SLUG_PARAM)
  @ApiParam(READING_SLUG_PARAM)
  @ApiParam({ name: 'stageId', format: 'uuid' })
  @ApiOkResponse({ type: SaveClubReadingStageResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: `${SCHEDULE_ERRORS} (startsOn only with stage 1)`,
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiForbiddenResponse({ type: ApiErrorResponse, description: FORBIDDEN })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: `${NOT_FOUND}, CLUB_READING_STAGE_NOT_FOUND`,
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: `CLUB_READING_CONCLUDED; ${STALE_CONFLICT}`,
  })
  async updateStage(
    @Param('slug') clubSlug: string,
    @Param('readingSlug') readingSlug: string,
    @Param('stageId') stageId: string,
    @Body() body: SaveClubReadingStageBody,
    @CurrentUser('id') userId: string,
  ): Promise<SaveClubReadingStageResponse> {
    return this.saveStage(clubSlug, readingSlug, stageId, body, userId);
  }

  @Delete(':readingSlug/stages/:stageId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a stage with its materials and files' })
  @ApiParam(CLUB_SLUG_PARAM)
  @ApiParam(READING_SLUG_PARAM)
  @ApiParam({ name: 'stageId', format: 'uuid' })
  @ApiQuery({
    name: 'expectedUpdatedAt',
    required: true,
    example: '2026-12-16T14:03:21.512Z',
    description:
      'The reading updatedAt from the view the page was loaded with; a reading saved since then (or a missing or ' +
      'malformed value) answers 409 CLUB_READING_CONFLICT',
  })
  @ApiNoContentResponse({ description: 'Stage removed, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'CLUB_READING_LAST_STAGE: a reading keeps at least one stage',
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiForbiddenResponse({ type: ApiErrorResponse, description: FORBIDDEN })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: `${NOT_FOUND}, CLUB_READING_STAGE_NOT_FOUND`,
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description: `CLUB_READING_CONCLUDED; ${STALE_CONFLICT}`,
  })
  async removeStage(
    @Param('slug') clubSlug: string,
    @Param('readingSlug') readingSlug: string,
    @Param('stageId') stageId: string,
    @Query('expectedUpdatedAt') expectedUpdatedAt: string,
    @CurrentUser('id') userId: string,
  ): Promise<void> {
    const result = await new RemoveClubReadingStage(
      this.access,
      this.readings,
      this.documents,
      this.clock,
    ).execute({ userId, clubSlug, readingSlug, stageId, expectedUpdatedAt });
    const output = unwrapClubResult(this.logger, result);
    this.warnOrphaned(output.orphanedMediaIds, readingSlug);
  }

  @Post(':readingSlug/materials')
  @HttpCode(HttpStatus.CREATED)
  @UseFilters(DocumentTooLargeFilter)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: DOCUMENT_MAX_BYTES },
    }),
  )
  @ApiOperation({
    summary:
      'Add a file (PDF, JPEG or PNG), a link, or an embedded video to a stage or to the whole reading',
  })
  @ApiParam(CLUB_SLUG_PARAM)
  @ApiParam(READING_SLUG_PARAM)
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: AddClubReadingMaterialBody })
  @ApiCreatedResponse({ type: AddClubReadingMaterialResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_READING_MATERIAL_KIND_INVALID (neither or both of file and url), CLUB_READING_MATERIAL_VIDEO_ROLE_INVALID, ' +
      'CLUB_READING_MATERIAL_TITLE_REQUIRED, CLUB_READING_MATERIAL_TITLE_TOO_LONG, ' +
      'CLUB_READING_MATERIAL_DESCRIPTION_TOO_LONG, CLUB_READING_MATERIAL_URL_INVALID, INVALID_URL, ' +
      'VIDEO_PROVIDER_UNSUPPORTED, CLUB_READING_MATERIAL_LIMIT (details [{ max }]), DOCUMENT_INVALID_TYPE, ' +
      'DOCUMENT_TOO_LARGE (details [{ maxBytes, actualBytes }], or [{ maxBytes }] when the upload was cut)',
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiForbiddenResponse({ type: ApiErrorResponse, description: FORBIDDEN })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: `${NOT_FOUND}, CLUB_READING_STAGE_NOT_FOUND`,
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_READING_CONCLUDED; CLUB_READING_CONFLICT: someone saved the reading meanwhile',
  })
  async addMaterial(
    @Param('slug') clubSlug: string,
    @Param('readingSlug') readingSlug: string,
    @UploadedFile() file: UploadedMaterialFile | undefined,
    @Body() body: AddClubReadingMaterialBody,
    @CurrentUser('id') userId: string,
  ): Promise<AddClubReadingMaterialResponse> {
    const bytes =
      file?.buffer === undefined ? null : new Uint8Array(file.buffer);
    const result = await new AddClubReadingMaterial(
      this.access,
      this.readings,
      this.documents,
      this.events,
      this.clock,
    ).execute({
      userId,
      clubSlug,
      readingSlug,
      // An empty multipart field is a material of the whole reading.
      stageId: body?.stageId ? body.stageId : null,
      kind: body?.kind ? body.kind : undefined,
      videoRole: body?.videoRole ? body.videoRole : null,
      title: body?.title,
      description: body?.description,
      url: body?.url,
      file: bytes,
    });
    if (result.isFailure) {
      const errors = result.errors ?? [];
      const details =
        errors.includes(MediaErrors.DOCUMENT_TOO_LARGE) && bytes !== null
          ? [{ maxBytes: DOCUMENT_MAX_BYTES, actualBytes: bytes.byteLength }]
          : undefined;
      throw clubExceptionOf(this.logger, errors, details);
    }
    return { materialId: result.instance.materialId };
  }

  @Delete(':readingSlug/materials/:materialId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Remove a material and its file' })
  @ApiParam(CLUB_SLUG_PARAM)
  @ApiParam(READING_SLUG_PARAM)
  @ApiParam({ name: 'materialId', format: 'uuid' })
  @ApiNoContentResponse({ description: 'Material removed, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: NO_INPUT_ERRORS,
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiForbiddenResponse({ type: ApiErrorResponse, description: FORBIDDEN })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: `${NOT_FOUND}, CLUB_READING_MATERIAL_NOT_FOUND`,
  })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_READING_CONCLUDED; CLUB_READING_CONFLICT: someone saved the reading meanwhile',
  })
  async removeMaterial(
    @Param('slug') clubSlug: string,
    @Param('readingSlug') readingSlug: string,
    @Param('materialId') materialId: string,
    @CurrentUser('id') userId: string,
  ): Promise<void> {
    const result = await new RemoveClubReadingMaterial(
      this.access,
      this.readings,
      this.documents,
      this.clock,
    ).execute({ userId, clubSlug, readingSlug, materialId });
    const output = unwrapClubResult(this.logger, result);
    this.warnOrphaned(
      output.orphanedMediaId === null ? [] : [output.orphanedMediaId],
      readingSlug,
    );
  }

  @Get(':readingSlug/materials/:materialId/download')
  @ApiOperation({
    summary:
      'Where an active member opens a material: the link, or a short-lived signed download of the file',
  })
  @ApiParam(CLUB_SLUG_PARAM)
  @ApiParam(READING_SLUG_PARAM)
  @ApiParam({ name: 'materialId', format: 'uuid' })
  @ApiOkResponse({ type: ClubReadingMaterialDownloadResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: NO_INPUT_ERRORS,
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiForbiddenResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_READING_FORBIDDEN: the person is no active member; CLUB_READING_MATERIAL_NOT_YET_AVAILABLE ' +
      '(details [{ availableOn }]): its stage has not started',
  })
  @ApiNotFoundResponse({
    type: ApiErrorResponse,
    description: `${NOT_FOUND}, CLUB_READING_MATERIAL_NOT_FOUND`,
  })
  async download(
    @Param('slug') clubSlug: string,
    @Param('readingSlug') readingSlug: string,
    @Param('materialId') materialId: string,
    @CurrentUser('id') userId: string,
  ): Promise<ClubReadingMaterialDownloadResponse> {
    const result = await new GetClubReadingMaterialDownload(
      this.access,
      this.readings,
      this.documents,
      this.clock,
    ).execute({ userId, clubSlug, readingSlug, materialId });
    const output = unwrapClubResult(this.logger, result);
    if (output.outcome === 'not_yet_available') {
      throw clubExceptionOf(
        this.logger,
        [ClubErrors.CLUB_READING_MATERIAL_NOT_YET_AVAILABLE],
        [{ availableOn: output.availableOn }],
      );
    }
    return { url: output.url };
  }

  @Post(':readingSlug/conclude')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Record the conclusion of a reading' })
  @ApiParam(CLUB_SLUG_PARAM)
  @ApiParam(READING_SLUG_PARAM)
  @ApiNoContentResponse({ description: 'Reading concluded, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: NO_INPUT_ERRORS,
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiForbiddenResponse({ type: ApiErrorResponse, description: FORBIDDEN })
  @ApiNotFoundResponse({ type: ApiErrorResponse, description: NOT_FOUND })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_READING_CONCLUDED: already concluded; CLUB_READING_CONFLICT: someone saved the reading meanwhile',
  })
  async conclude(
    @Param('slug') clubSlug: string,
    @Param('readingSlug') readingSlug: string,
    @CurrentUser('id') userId: string,
  ): Promise<void> {
    const result = await new ConcludeClubReading(
      this.access,
      this.readings,
      this.events,
      this.clock,
    ).execute({ userId, clubSlug, readingSlug });
    unwrapClubResult(this.logger, result);
  }

  @Delete(':readingSlug')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Remove a reading no discussion has reached yet, with every material file',
  })
  @ApiParam(CLUB_SLUG_PARAM)
  @ApiParam(READING_SLUG_PARAM)
  @ApiNoContentResponse({ description: 'Reading removed, empty body' })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: NO_INPUT_ERRORS,
  })
  @ApiUnauthorizedResponse({
    type: ApiErrorResponse,
    description: 'Missing or invalid token',
  })
  @ApiForbiddenResponse({ type: ApiErrorResponse, description: FORBIDDEN })
  @ApiNotFoundResponse({ type: ApiErrorResponse, description: NOT_FOUND })
  @ApiConflictResponse({
    type: ApiErrorResponse,
    description:
      'CLUB_READING_HAS_HISTORY: a discussion already happened (conclude it instead); CLUB_READING_CONCLUDED; ' +
      'CLUB_READING_CONFLICT: someone saved the reading meanwhile',
  })
  async remove(
    @Param('slug') clubSlug: string,
    @Param('readingSlug') readingSlug: string,
    @CurrentUser('id') userId: string,
  ): Promise<void> {
    const result = await new RemoveClubReading(
      this.access,
      this.readings,
      this.documents,
      this.clock,
    ).execute({ userId, clubSlug, readingSlug });
    const output = unwrapClubResult(this.logger, result);
    this.warnOrphaned(output.orphanedMediaIds, readingSlug);
  }

  private async saveStage(
    clubSlug: string,
    readingSlug: string,
    stageId: string | undefined,
    body: SaveClubReadingStageBody,
    userId: string,
  ): Promise<SaveClubReadingStageResponse> {
    const result = await new SaveClubReadingStage(
      this.access,
      this.readings,
      this.events,
      this.clock,
    ).execute({
      userId,
      clubSlug,
      readingSlug,
      stageId,
      startsOn: body?.startsOn,
      stage: body?.stage,
      expectedUpdatedAt: body?.expectedUpdatedAt,
    });
    const output = this.scheduled(result);
    return { stageId: output.stageId };
  }

  /** The output of a schedule command; a broken rule answers 400 with the violation code and its details. */
  private scheduled<T extends { outcome: string }>(
    result: Result<T | ScheduleRejection>,
  ): Exclude<T, ScheduleRejection> {
    const output = unwrapClubResult(this.logger, result);
    if (isRejection(output)) {
      throw clubExceptionOf(
        this.logger,
        [output.violation.code],
        [output.violation.details],
      );
    }
    return output as Exclude<T, ScheduleRejection>;
  }

  /** A file whose removal failed stays for a later cleanup; the answer does not change. */
  private warnOrphaned(mediaIds: string[], readingSlug: string): void {
    for (const mediaId of mediaIds) {
      this.logger.warn(
        `Orphaned club reading media ${mediaId} left by reading ${readingSlug}`,
      );
    }
  }
}

function isRejection(output: { outcome: string }): output is ScheduleRejection {
  return output.outcome === 'rejected';
}
