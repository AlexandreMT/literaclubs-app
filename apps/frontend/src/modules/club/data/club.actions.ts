'use server';

import type { GenreDTO } from '@literaclubs/catalog';
import type { ClubDraftSaveDTO, ClubStep, ClubViewDTO, SlugAvailabilityDTO } from '@literaclubs/club';
import type { ApiResult } from '@/shared/api/authenticated-api.client';
import {
  checkSlug,
  discardDraft,
  fetchCurrentDraft,
  publishDraft,
  removeCover,
  saveDraftStep,
  searchGenres,
  startDraft,
  type SaveStepBody,
} from './club-api.client';

export type ClubActionResult<T> = { ok: true; data: T } | { ok: false; errors: string[]; details: unknown[] };

export async function startDraftAction(name: string): Promise<ClubActionResult<ClubDraftSaveDTO>> {
  return actionResultOf(await startDraft(name));
}

/** The open draft, or `null`: read again when starting one answers `CLUB_DRAFT_EXISTS`. */
export async function currentDraftAction(): Promise<ClubActionResult<ClubViewDTO | null>> {
  return actionResultOf(await fetchCurrentDraft());
}

export async function saveDraftStepAction(
  clubId: string,
  step: `${ClubStep}`,
  body: SaveStepBody,
): Promise<ClubActionResult<ClubDraftSaveDTO>> {
  return actionResultOf(await saveDraftStep(clubId, step, body));
}

export async function publishDraftAction(clubId: string): Promise<ClubActionResult<{ slug: string }>> {
  return actionResultOf(await publishDraft(clubId));
}

export async function discardDraftAction(clubId: string): Promise<ClubActionResult<null>> {
  return actionResultOf(await discardDraft(clubId));
}

export async function checkSlugAction(slug: string): Promise<ClubActionResult<SlugAvailabilityDTO>> {
  return actionResultOf(await checkSlug(slug));
}

export async function searchGenresAction(query: string): Promise<ClubActionResult<GenreDTO[]>> {
  return actionResultOf(await searchGenres(query));
}

export async function removeCoverAction(clubId: string): Promise<ClubActionResult<null>> {
  return actionResultOf(await removeCover(clubId));
}

function actionResultOf<T>(result: ApiResult<T>): ClubActionResult<T> {
  return result.ok ? { ok: true, data: result.data } : { ok: false, errors: result.errors, details: result.details };
}
