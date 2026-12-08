'use server';

import type { ReadingGoalProgressDTO } from '@literaclubs/gamification';
import type { ApiResult } from '@/shared/api/authenticated-api.client';
import { deleteGoal, putGoal, putGoalSettings } from './goals-api.client';

export type ActionResult<T> = { ok: true; data: T } | { ok: false; errors: string[] };

export async function setGoalAction(year: number, targetBooks: number): Promise<ActionResult<ReadingGoalProgressDTO>> {
  return actionResultOf(await putGoal(year, { targetBooks }));
}

export async function removeGoalAction(year: number): Promise<ActionResult<null>> {
  return actionResultOf(await deleteGoal(year));
}

export async function setGoalsEnabledAction(enabled: boolean): Promise<ActionResult<null>> {
  return actionResultOf(await putGoalSettings({ goalsEnabled: enabled }));
}

function actionResultOf<T>(result: ApiResult<T>): ActionResult<T> {
  return result.ok ? { ok: true, data: result.data } : { ok: false, errors: result.errors };
}
