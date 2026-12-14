import 'server-only';

import type { GenreDTO } from '@literaclubs/catalog';
import type { ClubDraftSaveDTO, ClubStep, ClubViewDTO, SlugAvailabilityDTO } from '@literaclubs/club';
import { authenticatedJson, optionalAuthenticatedJson, type ApiResult } from '@/shared/api/authenticated-api.client';
import { CLUB_GENRE_SEARCH_LIMIT } from './club.constant';

/** The body of a step save: `advance` moves the draft on, `slug` claims an address, the rest are the step fields. */
export type SaveStepBody = {
  advance?: boolean;
  slug?: string;
  [field: string]: unknown;
};

export type ClubCoverDTO = { coverMediaId: string; coverUrl: string };

/** The draft the person is writing, or `null` when there is none (the API answers 204). */
export async function fetchCurrentDraft(): Promise<ApiResult<ClubViewDTO | null>> {
  const result = await authenticatedJson('/clubs/drafts/current', undefined, isViewOrEmpty);
  return result.ok ? { ok: true, data: result.data ?? null } : result;
}

export function startDraft(name: string): Promise<ApiResult<ClubDraftSaveDTO>> {
  return authenticatedJson('/clubs/drafts', jsonRequest('POST', { name }), isDraftSave);
}

export function saveDraftStep(
  clubId: string,
  step: `${ClubStep}`,
  body: SaveStepBody,
): Promise<ApiResult<ClubDraftSaveDTO>> {
  return authenticatedJson(
    `/clubs/drafts/${encodeURIComponent(clubId)}/steps/${encodeURIComponent(step)}`,
    jsonRequest('PATCH', body),
    isDraftSave,
  );
}

export function publishDraft(clubId: string): Promise<ApiResult<{ slug: string }>> {
  return authenticatedJson(`/clubs/drafts/${encodeURIComponent(clubId)}/publish`, { method: 'POST' }, isPublished);
}

export async function discardDraft(clubId: string): Promise<ApiResult<null>> {
  const result = await authenticatedJson(`/clubs/drafts/${encodeURIComponent(clubId)}`, { method: 'DELETE' }, isEmpty);
  return result.ok ? { ok: true, data: null } : result;
}

export function checkSlug(slug: string): Promise<ApiResult<SlugAvailabilityDTO>> {
  const query = new URLSearchParams({ slug });
  return authenticatedJson(`/clubs/slug-availability?${query.toString()}`, undefined, isSlugAvailability);
}

export function searchGenres(query: string): Promise<ApiResult<GenreDTO[]>> {
  const params = new URLSearchParams({ query, limit: String(CLUB_GENRE_SEARCH_LIMIT) });
  return authenticatedJson(`/catalog/genres?${params.toString()}`, undefined, isGenreList);
}

/** A club page anyone may read; a signed-in person's token is sent so the API can show what only members see. */
export function fetchClubBySlug(slug: string): Promise<ApiResult<ClubViewDTO>> {
  return optionalAuthenticatedJson(`/clubs/${encodeURIComponent(slug)}`, undefined, isClubView);
}

/** Sends the picked file on to the API as `multipart/form-data` (the boundary header is set by `fetch`). */
export function forwardCover(clubId: string, file: File): Promise<ApiResult<ClubCoverDTO>> {
  const body = new FormData();
  body.set('file', file, file.name);
  return authenticatedJson(`/clubs/${encodeURIComponent(clubId)}/cover`, { method: 'POST', body }, isCover);
}

export async function removeCover(clubId: string): Promise<ApiResult<null>> {
  const result = await authenticatedJson(`/clubs/${encodeURIComponent(clubId)}/cover`, { method: 'DELETE' }, isEmpty);
  return result.ok ? { ok: true, data: null } : result;
}

function jsonRequest(method: 'POST' | 'PATCH', body: object): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEmpty(value: unknown): value is undefined {
  return value === undefined;
}

function isClubView(value: unknown): value is ClubViewDTO {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.status === 'string' &&
    typeof value.furthestStep === 'string' &&
    Array.isArray(value.genres)
  );
}

function isViewOrEmpty(value: unknown): value is ClubViewDTO | undefined {
  return value === undefined || isClubView(value);
}

function isDraftSave(value: unknown): value is ClubDraftSaveDTO {
  return isRecord(value) && isClubView(value.draft) && (value.slugConflict === null || isRecord(value.slugConflict));
}

function isPublished(value: unknown): value is { slug: string } {
  return isRecord(value) && typeof value.slug === 'string';
}

function isSlugAvailability(value: unknown): value is SlugAvailabilityDTO {
  return isRecord(value) && typeof value.slug === 'string' && typeof value.available === 'boolean';
}

function isGenreList(value: unknown): value is GenreDTO[] {
  return (
    Array.isArray(value) &&
    value.every((item) => isRecord(item) && typeof item.id === 'string' && typeof item.name === 'string')
  );
}

function isCover(value: unknown): value is ClubCoverDTO {
  return isRecord(value) && typeof value.coverMediaId === 'string' && typeof value.coverUrl === 'string';
}
