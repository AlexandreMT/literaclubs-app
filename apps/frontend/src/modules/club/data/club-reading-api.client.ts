import 'server-only';

import type { ClubReadingViewDTO, CurrentClubReadingsDTO } from '@literaclubs/club';
import { authenticatedJson, optionalAuthenticatedJson, type ApiResult } from '@/shared/api/authenticated-api.client';

/** A stage as a person types it; the discussion is a day and a time in the club's zone. */
export type ClubReadingStageFields = {
  pageFrom: number;
  pageTo: number;
  chapterFrom?: number | null;
  chapterTo?: number | null;
  discussionDate: string;
  discussionTime: string;
};

export type StartReadingBody = {
  workId: string;
  editionId?: string | null;
  startsOn: string;
  firstStage: ClubReadingStageFields;
};

/**
 * `startsOn` moves the reading start along with the stage (only stage 1 may). `expectedUpdatedAt` is the reading's
 * `updatedAt` from the view the form was loaded with: a reading saved since then answers `CLUB_READING_CONFLICT`.
 */
export type SaveStageBody = { stage: ClubReadingStageFields; startsOn?: string; expectedUpdatedAt: string };

export type ChangeBookBody = { workId: string; editionId?: string | null; expectedUpdatedAt: string };

export type StartedReadingDTO = { slug: string };
export type SavedStageDTO = { stageId: string };
export type AddedMaterialDTO = { materialId: string };
export type MaterialDownloadDTO = { url: string };

const readings = (clubSlug: string) => `/clubs/${encodeURIComponent(clubSlug)}/readings`;
const reading = (clubSlug: string, readingSlug: string) => `${readings(clubSlug)}/${encodeURIComponent(readingSlug)}`;

/** The readings in progress or coming up; open to anyone who can see the club, a token adds what members see. */
export function fetchCurrentReadings(clubSlug: string): Promise<ApiResult<CurrentClubReadingsDTO>> {
  return optionalAuthenticatedJson(`${readings(clubSlug)}/current`, undefined, isCurrentReadings);
}

/** One reading with its stages; the materials come only for an active member. */
export function fetchClubReading(clubSlug: string, readingSlug: string): Promise<ApiResult<ClubReadingViewDTO>> {
  return optionalAuthenticatedJson(reading(clubSlug, readingSlug), undefined, isReadingView);
}

export function startReading(clubSlug: string, body: StartReadingBody): Promise<ApiResult<StartedReadingDTO>> {
  return authenticatedJson(readings(clubSlug), jsonRequest('POST', body), isStartedReading);
}

/** Adds a stage, or saves the one named by `stageId`. */
export function saveStage(
  clubSlug: string,
  readingSlug: string,
  body: SaveStageBody,
  stageId?: string,
): Promise<ApiResult<SavedStageDTO>> {
  const base = `${reading(clubSlug, readingSlug)}/stages`;
  return stageId === undefined
    ? authenticatedJson(base, jsonRequest('POST', body), isSavedStage)
    : authenticatedJson(`${base}/${encodeURIComponent(stageId)}`, jsonRequest('PATCH', body), isSavedStage);
}

/** `expectedUpdatedAt` is the reading's `updatedAt` the page was loaded with, as for a stage save. */
export function removeStage(
  clubSlug: string,
  readingSlug: string,
  stageId: string,
  expectedUpdatedAt: string,
): Promise<ApiResult<null>> {
  const query = new URLSearchParams({ expectedUpdatedAt });
  return emptyResult(`${reading(clubSlug, readingSlug)}/stages/${encodeURIComponent(stageId)}?${query}`, {
    method: 'DELETE',
  });
}

export function changeBook(clubSlug: string, readingSlug: string, body: ChangeBookBody): Promise<ApiResult<null>> {
  return emptyResult(`${reading(clubSlug, readingSlug)}/book`, jsonRequest('PUT', body));
}

/** Sends the material (`file` or `url`, `title`, `description`, `stageId`) on to the API as `multipart/form-data`. */
export function forwardMaterial(
  clubSlug: string,
  readingSlug: string,
  form: FormData,
): Promise<ApiResult<AddedMaterialDTO>> {
  return authenticatedJson(
    `${reading(clubSlug, readingSlug)}/materials`,
    { method: 'POST', body: form },
    isAddedMaterial,
  );
}

export function removeMaterial(clubSlug: string, readingSlug: string, materialId: string): Promise<ApiResult<null>> {
  return emptyResult(`${reading(clubSlug, readingSlug)}/materials/${encodeURIComponent(materialId)}`, {
    method: 'DELETE',
  });
}

/** Where a member opens a material: its link, or a short-lived signed address of the file. */
export function materialDownloadUrl(
  clubSlug: string,
  readingSlug: string,
  materialId: string,
): Promise<ApiResult<MaterialDownloadDTO>> {
  return authenticatedJson(
    `${reading(clubSlug, readingSlug)}/materials/${encodeURIComponent(materialId)}/download`,
    undefined,
    isMaterialDownload,
  );
}

export function concludeReading(clubSlug: string, readingSlug: string): Promise<ApiResult<null>> {
  return emptyResult(`${reading(clubSlug, readingSlug)}/conclude`, { method: 'POST' });
}

export function removeReading(clubSlug: string, readingSlug: string): Promise<ApiResult<null>> {
  return emptyResult(reading(clubSlug, readingSlug), { method: 'DELETE' });
}

async function emptyResult(path: string, init: RequestInit): Promise<ApiResult<null>> {
  const result = await authenticatedJson(path, init, isEmpty);
  return result.ok ? { ok: true, data: null } : result;
}

function jsonRequest(method: 'POST' | 'PUT' | 'PATCH', body: object): RequestInit {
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

function isCurrentReadings(value: unknown): value is CurrentClubReadingsDTO {
  return isRecord(value) && typeof value.canManage === 'boolean' && Array.isArray(value.readings);
}

function isReadingView(value: unknown): value is ClubReadingViewDTO {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.slug === 'string' &&
    Array.isArray(value.stages) &&
    isRecord(value.book)
  );
}

function isStartedReading(value: unknown): value is StartedReadingDTO {
  return isRecord(value) && typeof value.slug === 'string';
}

function isSavedStage(value: unknown): value is SavedStageDTO {
  return isRecord(value) && typeof value.stageId === 'string';
}

function isAddedMaterial(value: unknown): value is AddedMaterialDTO {
  return isRecord(value) && typeof value.materialId === 'string';
}

function isMaterialDownload(value: unknown): value is MaterialDownloadDTO {
  return isRecord(value) && typeof value.url === 'string';
}
