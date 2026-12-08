import 'server-only';

import type { ReadingGoalProgressDTO } from '@literaclubs/gamification';
import { authenticatedJson, type ApiResult } from '@/shared/api/authenticated-api.client';

export type SetReadingGoalRequest = {
  targetBooks: number;
};

export type SetGoalsEnabledRequest = {
  goalsEnabled: boolean;
};

export function fetchGoalProgress(year: number): Promise<ApiResult<ReadingGoalProgressDTO>> {
  return authenticatedJson(`/goals/reading/${encodeURIComponent(String(year))}`, undefined, isReadingGoalProgress);
}

export function putGoal(year: number, body: SetReadingGoalRequest): Promise<ApiResult<ReadingGoalProgressDTO>> {
  return authenticatedJson(
    `/goals/reading/${encodeURIComponent(String(year))}`,
    jsonRequest('PUT', body),
    isReadingGoalProgress,
  );
}

export async function deleteGoal(year: number): Promise<ApiResult<null>> {
  const result = await authenticatedJson(
    `/goals/reading/${encodeURIComponent(String(year))}`,
    { method: 'DELETE' },
    isEmpty,
  );
  return result.ok ? { ok: true, data: null } : result;
}

export async function putGoalSettings(body: SetGoalsEnabledRequest): Promise<ApiResult<null>> {
  const result = await authenticatedJson('/goals/settings', jsonRequest('PUT', body), isEmpty);
  return result.ok ? { ok: true, data: null } : result;
}

function jsonRequest(method: 'PUT', body: object): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  };
}

function isEmpty(value: unknown): value is undefined {
  return value === undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isReadingGoalProgress(value: unknown): value is ReadingGoalProgressDTO {
  return (
    isRecord(value) &&
    isNumber(value.year) &&
    typeof value.enabled === 'boolean' &&
    (value.target === undefined || isNumber(value.target)) &&
    isNumber(value.finished) &&
    typeof value.reached === 'boolean'
  );
}
