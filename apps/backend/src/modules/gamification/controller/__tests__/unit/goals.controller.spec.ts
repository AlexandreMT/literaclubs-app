import {
  BadRequestException,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import {
  GamificationErrors,
  GoalSettings,
  ReadingGoal,
} from '@literaclubs/gamification';
import { Result } from '@literaclubs/shared';
import { FinishedReadingsCountPrisma } from '../../../../library';
import { GoalSettingsPrisma } from '../../../provider/goal-settings.prisma';
import { ReadingGoalPrisma } from '../../../provider/reading-goal.prisma';
import { GoalsController } from '../../goals.controller';
import type {
  SetGoalsEnabledBody,
  SetReadingGoalBody,
} from '../../goals.request';

const ACCOUNT_ID = '00000000-0000-4000-8000-000000000001';
const NOW = new Date('2026-12-07T12:00:00.000Z');
const RAW_PRISMA_TEXT =
  '\nInvalid `prisma.readingGoal.findUnique()` invocation: connection refused';

function createController(deps: {
  readingGoals?: Partial<ReadingGoalPrisma>;
  goalSettings?: Partial<GoalSettingsPrisma>;
  finishedReadingsCount?: Partial<FinishedReadingsCountPrisma>;
  clock?: () => Date;
}) {
  return new GoalsController(
    (deps.readingGoals ?? {}) as ReadingGoalPrisma,
    (deps.goalSettings ?? {}) as GoalSettingsPrisma,
    (deps.finishedReadingsCount ?? {}) as FinishedReadingsCountPrisma,
    deps.clock ?? (() => NOW),
  );
}

describe('GoalsController', () => {
  let logError: jest.SpyInstance;

  beforeEach(() => {
    logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  test('GET /goals/reading/:year returns progress for valid year and hides target when disabled', async () => {
    const goal = ReadingGoal.create({
      id: '00000000-0000-4000-8000-000000000010',
      accountId: ACCOUNT_ID,
      year: 2026,
      targetBooks: 24,
      createdAt: NOW,
      updatedAt: NOW,
    });
    const findGoal = jest.fn().mockResolvedValue(Result.ok(goal));
    const findSettings = jest.fn().mockResolvedValue(Result.ok(null));
    const countFinished = jest.fn().mockResolvedValue(Result.ok(14));

    const controller = createController({
      readingGoals: { findByAccountAndYear: findGoal },
      goalSettings: { find: findSettings },
      finishedReadingsCount: { execute: countFinished },
    });

    await expect(controller.getProgress('2026', ACCOUNT_ID)).resolves.toEqual({
      year: 2026,
      enabled: true,
      target: 24,
      finished: 14,
      reached: false,
    });

    findSettings.mockResolvedValueOnce(
      Result.ok(
        GoalSettings.create({
          accountId: ACCOUNT_ID,
          goalsEnabled: false,
          updatedAt: NOW,
        }),
      ),
    );
    const disabledProgress = await controller.getProgress('2026', ACCOUNT_ID);
    expect(disabledProgress).toEqual({
      year: 2026,
      enabled: false,
      finished: 14,
      reached: false,
    });
    expect('target' in disabledProgress).toBe(false);
  });

  test.each(['abc', '2026.5', '2026abc', '', '1e4', '99999999999999999999'])(
    'GET, PUT and DELETE reject non-integer year %p with 400 GOAL_YEAR_INVALID',
    async (badYear) => {
      const findGoal = jest.fn();
      const saveGoal = jest.fn();
      const deleteGoal = jest.fn();
      const controller = createController({
        readingGoals: {
          findByAccountAndYear: findGoal,
          save: saveGoal,
          deleteByAccountAndYear: deleteGoal,
        },
      });

      await expect(
        controller.getProgress(badYear, ACCOUNT_ID),
      ).rejects.toMatchObject({
        status: 400,
        response: { message: [GamificationErrors.GOAL_YEAR_INVALID] },
      });
      await expect(
        controller.setGoal(badYear, { targetBooks: 10 }, ACCOUNT_ID),
      ).rejects.toMatchObject({
        status: 400,
        response: { message: [GamificationErrors.GOAL_YEAR_INVALID] },
      });
      await expect(
        controller.removeGoal(badYear, ACCOUNT_ID),
      ).rejects.toMatchObject({
        status: 400,
        response: { message: [GamificationErrors.GOAL_YEAR_INVALID] },
      });

      expect(findGoal).not.toHaveBeenCalled();
      expect(saveGoal).not.toHaveBeenCalled();
      expect(deleteGoal).not.toHaveBeenCalled();
    },
  );

  test('validates year against injected clock (allows 2027 in 2026, rejects 2028 and 1999)', async () => {
    const controller = createController({
      readingGoals: {
        findByAccountAndYear: jest.fn().mockResolvedValue(Result.ok(null)),
        save: jest.fn().mockResolvedValue(Result.ok()),
        deleteByAccountAndYear: jest.fn().mockResolvedValue(Result.ok()),
      },
      goalSettings: { find: jest.fn().mockResolvedValue(Result.ok(null)) },
      finishedReadingsCount: {
        execute: jest.fn().mockResolvedValue(Result.ok(0)),
      },
    });

    await expect(
      controller.setGoal('2027', { targetBooks: 12 }, ACCOUNT_ID),
    ).resolves.toEqual({
      year: 2027,
      enabled: true,
      target: 12,
      finished: 0,
      reached: false,
    });

    for (const outOfRange of ['1999', '2028']) {
      await expect(
        controller.getProgress(outOfRange, ACCOUNT_ID),
      ).rejects.toMatchObject({
        status: 400,
        response: { message: [GamificationErrors.GOAL_YEAR_INVALID] },
      });
      await expect(
        controller.setGoal(outOfRange, { targetBooks: 12 }, ACCOUNT_ID),
      ).rejects.toMatchObject({
        status: 400,
        response: { message: [GamificationErrors.GOAL_YEAR_INVALID] },
      });
      await expect(
        controller.removeGoal(outOfRange, ACCOUNT_ID),
      ).rejects.toMatchObject({
        status: 400,
        response: { message: [GamificationErrors.GOAL_YEAR_INVALID] },
      });
    }
  });

  test.each([0, -3, 2.5, 1001, '24', null, undefined])(
    'PUT /goals/reading/:year rejects invalid targetBooks %p with 400 GOAL_TARGET_INVALID',
    async (targetBooks) => {
      const controller = createController({
        readingGoals: {
          findByAccountAndYear: jest.fn(),
          save: jest.fn(),
        },
      });

      const attempt = controller.setGoal(
        '2026',
        { targetBooks } as unknown as SetReadingGoalBody,
        ACCOUNT_ID,
      );

      await expect(attempt).rejects.toBeInstanceOf(BadRequestException);
      await expect(attempt).rejects.toMatchObject({
        status: 400,
        response: { message: [GamificationErrors.GOAL_TARGET_INVALID] },
      });
    },
  );

  test('DELETE /goals/reading/:year delegates to RemoveReadingGoal', async () => {
    const deleteByAccountAndYear = jest.fn().mockResolvedValue(Result.ok());
    const controller = createController({
      readingGoals: { deleteByAccountAndYear },
    });

    await expect(
      controller.removeGoal('2026', ACCOUNT_ID),
    ).resolves.toBeUndefined();
    expect(deleteByAccountAndYear).toHaveBeenCalledWith(ACCOUNT_ID, 2026);
  });

  test('PUT /goals/settings updates boolean and rejects non-boolean values with 400 INVALID_VALUE', async () => {
    const saveSettings = jest.fn().mockResolvedValue(Result.ok());
    const controller = createController({
      goalSettings: {
        find: jest.fn().mockResolvedValue(Result.ok(null)),
        save: saveSettings,
      },
    });

    await expect(
      controller.setSettings({ goalsEnabled: false }, ACCOUNT_ID),
    ).resolves.toBeUndefined();
    expect(saveSettings).toHaveBeenCalledTimes(1);
    expect(saveSettings.mock.calls[0]?.[0]?.goalsEnabled).toBe(false);

    for (const invalid of [undefined, null, 'false', 1, 0]) {
      await expect(
        controller.setSettings(
          { goalsEnabled: invalid } as unknown as SetGoalsEnabledBody,
          ACCOUNT_ID,
        ),
      ).rejects.toMatchObject({
        status: 400,
        response: { message: ['INVALID_VALUE'] },
      });
    }
    expect(saveSettings).toHaveBeenCalledTimes(1);
  });

  test('unexpected repository or query errors map to logged 500 UNEXPECTED_ERROR', async () => {
    const controller = createController({
      readingGoals: {
        findByAccountAndYear: jest.fn().mockResolvedValue(Result.ok(null)),
        save: jest.fn().mockResolvedValue(Result.fail(RAW_PRISMA_TEXT)),
        deleteByAccountAndYear: jest
          .fn()
          .mockResolvedValue(Result.fail(RAW_PRISMA_TEXT)),
      },
      goalSettings: {
        find: jest.fn().mockResolvedValue(Result.ok(null)),
        save: jest.fn().mockResolvedValue(Result.fail(RAW_PRISMA_TEXT)),
      },
      finishedReadingsCount: {
        execute: jest.fn().mockResolvedValue(Result.fail(RAW_PRISMA_TEXT)),
      },
    });

    await expect(
      controller.getProgress('2026', ACCOUNT_ID),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
    await expect(
      controller.setGoal('2026', { targetBooks: 12 }, ACCOUNT_ID),
    ).rejects.toMatchObject({
      status: 500,
      response: { message: ['UNEXPECTED_ERROR'] },
    });
    await expect(
      controller.removeGoal('2026', ACCOUNT_ID),
    ).rejects.toMatchObject({
      status: 500,
      response: { message: ['UNEXPECTED_ERROR'] },
    });
    await expect(
      controller.setSettings({ goalsEnabled: false }, ACCOUNT_ID),
    ).rejects.toMatchObject({
      status: 500,
      response: { message: ['UNEXPECTED_ERROR'] },
    });
    expect(logError).toHaveBeenCalledTimes(4);
  });
});
