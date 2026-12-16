'use server';

import type { ApiResult } from '@/shared/api/authenticated-api.client';
import {
  changeBook,
  concludeReading,
  materialDownloadUrl,
  removeMaterial,
  removeReading,
  removeStage,
  saveStage,
  startReading,
  type ChangeBookBody,
  type MaterialDownloadDTO,
  type SavedStageDTO,
  type SaveStageBody,
  type StartedReadingDTO,
  type StartReadingBody,
} from './club-reading-api.client';

export type ClubReadingActionResult<T> = { ok: true; data: T } | { ok: false; errors: string[]; details: unknown[] };

export async function startReadingAction(
  clubSlug: string,
  body: StartReadingBody,
): Promise<ClubReadingActionResult<StartedReadingDTO>> {
  return actionResultOf(await startReading(clubSlug, body));
}

/** Adds a stage, or saves the one named by `stageId`. */
export async function saveStageAction(
  clubSlug: string,
  readingSlug: string,
  body: SaveStageBody,
  stageId?: string,
): Promise<ClubReadingActionResult<SavedStageDTO>> {
  return actionResultOf(await saveStage(clubSlug, readingSlug, body, stageId));
}

export async function removeStageAction(
  clubSlug: string,
  readingSlug: string,
  stageId: string,
  expectedUpdatedAt: string,
): Promise<ClubReadingActionResult<null>> {
  return actionResultOf(await removeStage(clubSlug, readingSlug, stageId, expectedUpdatedAt));
}

export async function changeBookAction(
  clubSlug: string,
  readingSlug: string,
  body: ChangeBookBody,
): Promise<ClubReadingActionResult<null>> {
  return actionResultOf(await changeBook(clubSlug, readingSlug, body));
}

export async function removeMaterialAction(
  clubSlug: string,
  readingSlug: string,
  materialId: string,
): Promise<ClubReadingActionResult<null>> {
  return actionResultOf(await removeMaterial(clubSlug, readingSlug, materialId));
}

/** The address to open a material at; answers `CLUB_READING_MATERIAL_NOT_YET_AVAILABLE` before its stage starts. */
export async function materialDownloadAction(
  clubSlug: string,
  readingSlug: string,
  materialId: string,
): Promise<ClubReadingActionResult<MaterialDownloadDTO>> {
  return actionResultOf(await materialDownloadUrl(clubSlug, readingSlug, materialId));
}

export async function concludeReadingAction(
  clubSlug: string,
  readingSlug: string,
): Promise<ClubReadingActionResult<null>> {
  return actionResultOf(await concludeReading(clubSlug, readingSlug));
}

export async function removeReadingAction(
  clubSlug: string,
  readingSlug: string,
): Promise<ClubReadingActionResult<null>> {
  return actionResultOf(await removeReading(clubSlug, readingSlug));
}

function actionResultOf<T>(result: ApiResult<T>): ClubReadingActionResult<T> {
  return result.ok ? { ok: true, data: result.data } : { ok: false, errors: result.errors, details: result.details };
}
