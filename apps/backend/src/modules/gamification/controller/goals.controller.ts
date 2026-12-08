import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Logger,
  Param,
  Put,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiInternalServerErrorResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  GOAL_YEAR_MIN,
  GamificationErrors,
  GetReadingGoalProgress,
  RemoveReadingGoal,
  SetGoalsEnabled,
  SetReadingGoal,
  isGamificationErrorCode,
} from '@literaclubs/gamification';
import { Result } from '@literaclubs/shared';
import { CurrentUser } from '../../../shared/decorators';
import { ApiErrorResponse, unexpectedError } from '../../../shared/errors';
import { FinishedReadingsCountPrisma } from '../../library';
import {
  GAMIFICATION_CLOCK,
  type GamificationClock,
} from '../provider/gamification-clock.provider';
import { GoalSettingsPrisma } from '../provider/goal-settings.prisma';
import { ReadingGoalPrisma } from '../provider/reading-goal.prisma';
import { SetGoalsEnabledBody, SetReadingGoalBody } from './goals.request';
import { ReadingGoalProgressResponse } from './goals.response';

const SHARED_CODES: readonly string[] = ['INVALID_ID', 'INVALID_VALUE'];

const isKnownGamificationCode = (code: string): boolean =>
  isGamificationErrorCode(code) || SHARED_CODES.includes(code);

const YEAR_PARAM = {
  name: 'year',
  type: Number,
  example: 2026,
  description: `Calendar year (from ${GOAL_YEAR_MIN} up to next UTC year)`,
};

function parseYearParam(raw: string): Result<number> {
  if (!/^-?\d+$/.test(raw)) {
    return Result.fail(GamificationErrors.GOAL_YEAR_INVALID);
  }
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) {
    return Result.fail(GamificationErrors.GOAL_YEAR_INVALID);
  }
  return Result.ok(parsed);
}

@ApiTags('goals')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  type: ApiErrorResponse,
  description: 'Missing or invalid token',
})
@ApiInternalServerErrorResponse({
  type: ApiErrorResponse,
  description:
    'UNEXPECTED_ERROR: any failure that is no gamification error code (a database error, say), logged on the server',
})
@Controller('goals')
export class GoalsController {
  private readonly logger = new Logger(GoalsController.name);

  constructor(
    private readonly readingGoals: ReadingGoalPrisma,
    private readonly goalSettings: GoalSettingsPrisma,
    private readonly finishedReadingsCount: FinishedReadingsCountPrisma,
    @Inject(GAMIFICATION_CLOCK)
    private readonly clock: GamificationClock = () => new Date(),
  ) {}

  @Get('reading/:year')
  @ApiOperation({
    summary:
      'Read the signed-in member reading goal progress for a calendar year',
  })
  @ApiParam(YEAR_PARAM)
  @ApiOkResponse({ type: ReadingGoalProgressResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'GOAL_YEAR_INVALID, INVALID_ID',
  })
  async getProgress(
    @Param('year') rawYear: string,
    @CurrentUser('id') accountId: string,
  ): Promise<ReadingGoalProgressResponse> {
    const year = this.unwrap(parseYearParam(rawYear));
    const result = await new GetReadingGoalProgress(
      this.readingGoals,
      this.goalSettings,
      this.finishedReadingsCount,
      this.clock,
    ).execute({ accountId, year });
    return this.unwrap(result);
  }

  @Put('reading/:year')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Create or update the signed-in member reading goal for a calendar year',
  })
  @ApiParam(YEAR_PARAM)
  @ApiOkResponse({ type: ReadingGoalProgressResponse })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'GOAL_YEAR_INVALID, GOAL_TARGET_INVALID, INVALID_ID',
  })
  async setGoal(
    @Param('year') rawYear: string,
    @Body() body: SetReadingGoalBody,
    @CurrentUser('id') accountId: string,
  ): Promise<ReadingGoalProgressResponse> {
    const year = this.unwrap(parseYearParam(rawYear));
    const result = await new SetReadingGoal(
      this.readingGoals,
      this.goalSettings,
      this.finishedReadingsCount,
      this.clock,
    ).execute({
      accountId,
      year,
      targetBooks: body?.targetBooks,
    });
    return this.unwrap(result);
  }

  @Delete('reading/:year')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Remove the signed-in member reading goal for a calendar year (idempotent)',
  })
  @ApiParam(YEAR_PARAM)
  @ApiNoContentResponse({
    description: 'Reading goal removed if present, empty body',
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'GOAL_YEAR_INVALID, INVALID_ID',
  })
  async removeGoal(
    @Param('year') rawYear: string,
    @CurrentUser('id') accountId: string,
  ): Promise<void> {
    const year = this.unwrap(parseYearParam(rawYear));
    const result = await new RemoveReadingGoal(
      this.readingGoals,
      this.clock,
    ).execute({ accountId, year });
    this.unwrap(result);
  }

  @Put('settings')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary:
      'Enable or disable personal reading goals for the signed-in member',
  })
  @ApiNoContentResponse({
    description: 'Goal settings updated, empty body',
  })
  @ApiBadRequestResponse({
    type: ApiErrorResponse,
    description: 'INVALID_VALUE, INVALID_ID',
  })
  async setSettings(
    @Body() body: SetGoalsEnabledBody,
    @CurrentUser('id') accountId: string,
  ): Promise<void> {
    if (typeof body?.goalsEnabled !== 'boolean') {
      throw this.exceptionOf(['INVALID_VALUE']);
    }
    const result = await new SetGoalsEnabled(
      this.goalSettings,
      this.clock,
    ).execute({
      accountId,
      goalsEnabled: body.goalsEnabled,
    });
    this.unwrap(result);
  }

  private unwrap<T>(result: Result<T>): T {
    if (result.isOk) {
      return result.instance;
    }
    throw this.exceptionOf(result.errors ?? []);
  }

  private exceptionOf(errors: readonly string[]): HttpException {
    if (errors.length === 0 || !errors.every(isKnownGamificationCode)) {
      return unexpectedError(
        this.logger,
        'Unexpected gamification failure',
        errors,
      );
    }
    return new BadRequestException({ message: [...errors] });
  }
}
