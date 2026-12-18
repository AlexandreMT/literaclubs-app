import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import {
  AddClubReadingMaterial,
  type ClubReadingAccess,
  ClubReadingMaterialKind,
  ClubReadingVideoRole,
  type ClubReadingViewAssembler,
  GetClubReadingMaterialDownload,
  RemoveClubReadingStage,
  SaveClubReadingStage,
} from '@literaclubs/club';
import { Result } from '@literaclubs/shared';
import type { InProcessEventBus } from '../../../../../shared/events';
import type {
  WorkEditionsPrisma,
  WorkSummariesPrisma,
} from '../../../../catalog';
import type { MediaDocumentStore } from '../../../../media';
import type {
  ClubReadingBySlugPrisma,
  CurrentClubReadingsPrisma,
} from '../../../provider/club-reading-read.prisma';
import type { ClubReadingPrisma } from '../../../provider/club-reading.prisma';
import { ClubReadingsController } from '../../club-readings.controller';

const USER = '00000000-0000-4000-8000-000000000001';
const STAGE = '00000000-0000-4000-8000-000000000002';
const MATERIAL = '00000000-0000-4000-8000-000000000003';
const RAW_PRISMA_TEXT =
  '\nInvalid `prisma.clubReading.findFirst()` invocation: connection refused';

const VERSION = '2026-12-16T14:03:21.512Z';
const STAGE_BODY = {
  stage: {
    pageFrom: 140,
    pageTo: 200,
    discussionDate: '2026-12-20',
    discussionTime: '20:00',
  },
  expectedUpdatedAt: VERSION,
};

function createController(): ClubReadingsController {
  return new ClubReadingsController(
    {} as ClubReadingAccess,
    {} as ClubReadingPrisma,
    {} as ClubReadingBySlugPrisma,
    {} as CurrentClubReadingsPrisma,
    {} as ClubReadingViewAssembler,
    {} as WorkSummariesPrisma,
    {} as WorkEditionsPrisma,
    {} as MediaDocumentStore,
    {} as InProcessEventBus,
  );
}

async function thrownBy(promise: Promise<unknown>): Promise<HttpException> {
  try {
    await promise;
  } catch (error: unknown) {
    if (error instanceof HttpException) return error;
    throw error;
  }
  throw new Error('expected the call to throw');
}

describe('ClubReadingsController', () => {
  let logError: jest.SpyInstance;
  let logWarn: jest.SpyInstance;

  beforeEach(() => {
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    logWarn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  test('a rejected schedule answers 400 with the violation code and its details', async () => {
    jest.spyOn(SaveClubReadingStage.prototype, 'execute').mockResolvedValue(
      Result.ok({
        outcome: 'rejected',
        violation: {
          code: 'CLUB_READING_STAGE_OVERLAP',
          details: { stage: 3, previousStage: 2, previousPageTo: 148 },
        },
      }),
    );

    const error = await thrownBy(
      createController().addStage('clube', 'leitura', STAGE_BODY, USER),
    );

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getResponse()).toEqual({
      message: ['CLUB_READING_STAGE_OVERLAP'],
      details: [{ stage: 3, previousStage: 2, previousPageTo: 148 }],
    });
  });

  test('a material not yet available answers 403 with the day it opens', async () => {
    jest
      .spyOn(GetClubReadingMaterialDownload.prototype, 'execute')
      .mockResolvedValue(
        Result.ok({ outcome: 'not_yet_available', availableOn: '2026-12-21' }),
      );

    const error = await thrownBy(
      createController().download('clube', 'leitura', MATERIAL, USER),
    );

    expect(error).toBeInstanceOf(ForbiddenException);
    expect(error.getResponse()).toEqual({
      message: ['CLUB_READING_MATERIAL_NOT_YET_AVAILABLE'],
      details: [{ availableOn: '2026-12-21' }],
    });
  });

  test('an error string that is no known code answers 500 UNEXPECTED_ERROR and is logged', async () => {
    jest
      .spyOn(SaveClubReadingStage.prototype, 'execute')
      .mockResolvedValue(Result.fail(RAW_PRISMA_TEXT));

    const error = await thrownBy(
      createController().updateStage(
        'clube',
        'leitura',
        STAGE,
        STAGE_BODY,
        USER,
      ),
    );

    expect(error).toBeInstanceOf(InternalServerErrorException);
    expect(error.getResponse()).toEqual({ message: ['UNEXPECTED_ERROR'] });
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
  });

  test('a file whose removal failed is logged with logger.warn and the removal still answers', async () => {
    const execute = jest
      .spyOn(RemoveClubReadingStage.prototype, 'execute')
      .mockResolvedValue(Result.ok({ orphanedMediaIds: [MATERIAL] }));

    await expect(
      createController().removeStage('clube', 'leitura', STAGE, VERSION, USER),
    ).resolves.toBeUndefined();

    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({ stageId: STAGE, expectedUpdatedAt: VERSION }),
    );
    expect(logWarn).toHaveBeenCalledWith(expect.stringContaining(MATERIAL));
  });

  test('addMaterial forwards kind and videoRole and maps VIDEO_PROVIDER_UNSUPPORTED to 400', async () => {
    const execute = jest
      .spyOn(AddClubReadingMaterial.prototype, 'execute')
      .mockResolvedValueOnce(Result.ok({ materialId: MATERIAL }))
      .mockResolvedValueOnce(Result.fail('VIDEO_PROVIDER_UNSUPPORTED'));

    const created = await createController().addMaterial(
      'clube',
      'leitura',
      undefined,
      {
        title: 'Live',
        kind: ClubReadingMaterialKind.Video,
        videoRole: ClubReadingVideoRole.Live,
        url: 'https://www.youtube.com/live/dQw4w9WgXcQ',
      },
      USER,
    );
    expect(created).toEqual({ materialId: MATERIAL });
    expect(execute).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: ClubReadingMaterialKind.Video,
        videoRole: ClubReadingVideoRole.Live,
      }),
    );

    const error = await thrownBy(
      createController().addMaterial(
        'clube',
        'leitura',
        undefined,
        {
          title: 'Video',
          kind: ClubReadingMaterialKind.Video,
          videoRole: ClubReadingVideoRole.Support,
          url: 'https://example.com/video',
        },
        USER,
      ),
    );
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getResponse()).toEqual({
      message: ['VIDEO_PROVIDER_UNSUPPORTED'],
    });
  });
});
