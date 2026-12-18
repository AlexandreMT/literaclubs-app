import {
  BadRequestException,
  HttpException,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Response } from 'express';
import {
  ClubFormat,
  ClubType,
  ClubViewAssembler,
  ClubVisibility,
  JoinPolicy,
  MeetingCadence,
} from '@literaclubs/club';
import { Result } from '@literaclubs/shared';
import { PrismaService } from '../../../../../db/prisma.service';
import { GenresByIdsPrisma } from '../../../../catalog';
import { MediaImageStore } from '../../../../media';
import { makeClub } from '../../../provider/__tests__/e2e/club-fixtures';
import { OpenClubDraftPrisma } from '../../../provider/club-read.prisma';
import { ClubPrisma } from '../../../provider/club.prisma';
import { MembershipPrisma } from '../../../provider/membership.prisma';
import { ClubDraftsController } from '../../club-drafts.controller';

const USER = '00000000-0000-4000-8000-000000000001';
const COVER = '00000000-0000-4000-8000-000000000009';
const RAW_PRISMA_TEXT =
  '\nInvalid `prisma.club.findFirst()` invocation: connection refused';

function createController(deps: {
  clubs?: Partial<ClubPrisma>;
  openDrafts?: Partial<OpenClubDraftPrisma>;
  genres?: Partial<GenresByIdsPrisma>;
  images?: Partial<MediaImageStore>;
  views?: Partial<ClubViewAssembler>;
}): ClubDraftsController {
  return new ClubDraftsController(
    (deps.clubs ?? {}) as ClubPrisma,
    {} as MembershipPrisma,
    (deps.openDrafts ?? {}) as OpenClubDraftPrisma,
    (deps.genres ?? {}) as GenresByIdsPrisma,
    {} as PrismaService,
    (deps.images ?? {}) as MediaImageStore,
    (deps.views ?? {}) as ClubViewAssembler,
  );
}

/** A draft of USER with every required field but the rules. */
function draftWithoutRules(coverMediaId: string | null = null) {
  return makeClub({
    creatorId: USER,
    coverMediaId,
    description: 'Um clube para ler clássicos.',
    clubType: ClubType.GENERAL,
    primaryLanguage: 'pt',
    countryCode: 'BR',
    format: ClubFormat.ONLINE,
    meetingCadence: MeetingCadence.MONTHLY,
    timeZone: 'America/Sao_Paulo',
    visibility: ClubVisibility.PUBLIC,
    joinPolicy: JoinPolicy.OPEN,
  });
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

describe('ClubDraftsController', () => {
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

  test('publish turns an incomplete draft into 400 CLUB_INCOMPLETE with the missing fields', async () => {
    const draft = draftWithoutRules();
    const controller = createController({
      clubs: { findById: jest.fn().mockResolvedValue(Result.ok(draft)) },
    });

    const error = await thrownBy(controller.publish(draft.id, USER));

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getResponse()).toEqual({
      message: ['CLUB_INCOMPLETE'],
      details: [{ fields: ['rules'] }],
    });
  });

  test('an error string that is no known code answers 500 UNEXPECTED_ERROR and is logged', async () => {
    const controller = createController({
      clubs: {
        findById: jest.fn().mockResolvedValue(Result.fail(RAW_PRISMA_TEXT)),
      },
    });

    const error = await thrownBy(
      controller.publish('00000000-0000-4000-8000-000000000002', USER),
    );

    expect(error).toBeInstanceOf(InternalServerErrorException);
    expect(error.getResponse()).toEqual({ message: ['UNEXPECTED_ERROR'] });
    expect(logError).toHaveBeenCalledWith(
      expect.stringContaining('connection refused'),
    );
  });

  test('another person draft answers 404 CLUB_NOT_FOUND', async () => {
    const draft = makeClub();
    const controller = createController({
      clubs: { findById: jest.fn().mockResolvedValue(Result.ok(draft)) },
    });

    const error = await thrownBy(controller.publish(draft.id, USER));

    expect(error).toBeInstanceOf(NotFoundException);
    expect(error.getResponse()).toEqual({ message: ['CLUB_NOT_FOUND'] });
  });

  test('discard logs an orphaned cover with logger.warn and still answers', async () => {
    const draft = draftWithoutRules(COVER);
    const controller = createController({
      clubs: {
        findById: jest.fn().mockResolvedValue(Result.ok(draft)),
        save: jest.fn().mockResolvedValue(Result.ok()),
      },
      images: { remove: jest.fn().mockResolvedValue(Result.fail('S3 down')) },
    });

    await expect(controller.discard(draft.id, USER)).resolves.toBeUndefined();

    expect(logWarn).toHaveBeenCalledTimes(1);
    expect(logWarn.mock.calls[0][0]).toEqual(expect.stringContaining(COVER));
    expect(logWarn.mock.calls[0][0]).toEqual(expect.stringContaining(draft.id));
  });

  test('an upload without a file answers 400 IMAGE_INVALID_TYPE', async () => {
    const controller = createController({});

    const error = await thrownBy(
      controller.setCover(
        '00000000-0000-4000-8000-000000000002',
        undefined,
        USER,
      ),
    );

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getResponse()).toEqual({ message: ['IMAGE_INVALID_TYPE'] });
  });

  test('a cover the store finds too large carries maxBytes and actualBytes', async () => {
    const draft = draftWithoutRules();
    const controller = createController({
      clubs: { findById: jest.fn().mockResolvedValue(Result.ok(draft)) },
      images: {
        store: jest.fn().mockResolvedValue(Result.fail('IMAGE_TOO_LARGE')),
      },
    });

    const error = await thrownBy(
      controller.setCover(draft.id, { buffer: Buffer.alloc(10) }, USER),
    );

    expect(error).toBeInstanceOf(BadRequestException);
    expect(error.getResponse()).toEqual({
      message: ['IMAGE_TOO_LARGE'],
      details: [{ maxBytes: 5242880, actualBytes: 10 }],
    });
  });

  test('startDraft, currentDraft, and saveStep forward resolved Accept-Language', async () => {
    const draft = draftWithoutRules();
    const assemble = jest.fn().mockResolvedValue(Result.ok({ id: draft.id }));
    const genresExecute = jest.fn().mockResolvedValue(
      Result.ok([
        {
          id: '00000000-0000-4000-8000-000000000010',
          key: 'poetry',
          name: 'Poesía',
        },
      ]),
    );
    const controller = createController({
      clubs: {
        findOpenDraftOf: jest.fn().mockResolvedValue(Result.ok(null)),
        findSlugHolders: jest.fn().mockResolvedValue(Result.ok([])),
        create: jest.fn().mockResolvedValue(Result.ok()),
        findById: jest.fn().mockResolvedValue(Result.ok(draft)),
        save: jest.fn().mockResolvedValue(Result.ok()),
      },
      openDrafts: {
        execute: jest.fn().mockResolvedValue(Result.ok({ id: draft.id })),
      },
      genres: { execute: genresExecute },
      views: { assemble },
    });

    await controller.startDraft({ name: 'Leitores' }, USER, 'es-ES');
    expect(assemble).toHaveBeenLastCalledWith(
      expect.objectContaining({ name: 'Leitores' }),
      'es',
    );

    const res = { status: jest.fn() } as unknown as Response;
    await controller.currentDraft(USER, res, 'pt-BR');
    expect(assemble).toHaveBeenLastCalledWith({ id: draft.id }, 'pt-BR');

    const genreId = '00000000-0000-4000-8000-000000000010';
    await controller.saveStep(
      draft.id,
      'audience',
      { genreIds: [genreId] },
      USER,
      'fr-FR',
    );
    expect(genresExecute).toHaveBeenCalledWith([genreId], 'en');
    expect(assemble).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: draft.id }),
      'en',
    );
  });

  test('saveStep maps INVALID_URL and VIDEO_PROVIDER_UNSUPPORTED to 400 BadRequest', async () => {
    const draft = draftWithoutRules();
    const controller = createController({
      clubs: { findById: jest.fn().mockResolvedValue(Result.ok(draft)) },
    });

    const invalidUrl = await thrownBy(
      controller.saveStep(
        draft.id,
        'identity',
        { introVideoUrl: 'not-a-url' },
        USER,
      ),
    );
    expect(invalidUrl).toBeInstanceOf(BadRequestException);
    expect(invalidUrl.getResponse()).toEqual({ message: ['INVALID_URL'] });

    const unsupported = await thrownBy(
      controller.saveStep(
        draft.id,
        'identity',
        { introVideoUrl: 'https://example.com/v' },
        USER,
      ),
    );
    expect(unsupported).toBeInstanceOf(BadRequestException);
    expect(unsupported.getResponse()).toEqual({
      message: ['VIDEO_PROVIDER_UNSUPPORTED'],
    });
  });
});
