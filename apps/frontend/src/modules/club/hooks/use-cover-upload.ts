'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import { NEW_CLUB_COVER_ROUTE } from '@/shared/routes.constant';
import type { ClubCoverDTO } from '../data/club-api.client';

export type UploadResult = { ok: true; data: ClubCoverDTO } | { ok: false; errors: string[]; details: unknown[] };

const FAILED: UploadResult = { ok: false, errors: [DEFAULT_API_ERROR], details: [] };

/**
 * Sends a cover to the `/clubs/new/cover` route handler with `XMLHttpRequest`, the one browser API that reports
 * upload progress. `progress` is the percentage sent, or `null` when nothing is uploading. An answer that is not
 * the route's JSON (the proxy redirecting an expired session to `/sign-in`, an HTML error page) is a failed upload.
 */
export function useCoverUpload(): {
  upload(clubId: string, file: File): Promise<UploadResult>;
  progress: number | null;
  abort(): void;
} {
  const [progress, setProgress] = useState<number | null>(null);
  const requestRef = useRef<XMLHttpRequest | null>(null);

  const abort = useCallback(() => {
    requestRef.current?.abort();
  }, []);

  // The page may stay mounted and hidden: leaving it stops the upload.
  useEffect(() => abort, [abort]);

  const upload = useCallback(
    (clubId: string, file: File) =>
      new Promise<UploadResult>((resolve) => {
        requestRef.current?.abort();
        const request = new XMLHttpRequest();
        requestRef.current = request;

        const finish = (result: UploadResult) => {
          if (requestRef.current === request) {
            requestRef.current = null;
            setProgress(null);
          }
          resolve(result);
        };

        request.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) setProgress(Math.round((event.loaded / event.total) * 100));
        };
        request.onload = () => finish(answerOf(request));
        request.onerror = () => finish(FAILED);
        request.onabort = () => finish(FAILED);
        request.ontimeout = () => finish(FAILED);

        const body = new FormData();
        body.set('clubId', clubId);
        body.set('file', file, file.name);
        request.open('POST', NEW_CLUB_COVER_ROUTE);
        request.setRequestHeader('Accept', 'application/json');
        setProgress(0);
        request.send(body);
      }),
    [],
  );

  return { upload, progress, abort };
}

function answerOf(request: XMLHttpRequest): UploadResult {
  if (!answeredByCoverRoute(request.responseURL)) return FAILED;
  if (!(request.getResponseHeader('content-type') ?? '').includes('application/json')) return FAILED;

  let payload: unknown;
  try {
    payload = JSON.parse(request.responseText);
  } catch {
    return FAILED;
  }
  if (!isRecord(payload)) return FAILED;

  if (payload.ok === true && isCover(payload.data)) return { ok: true, data: payload.data };
  if (payload.ok === false && isStringList(payload.errors) && payload.errors.length > 0) {
    return { ok: false, errors: payload.errors, details: Array.isArray(payload.details) ? payload.details : [] };
  }
  return FAILED;
}

/** A redirect ends on another path; an empty `responseURL` (older engines) is taken as unredirected. */
function answeredByCoverRoute(responseUrl: string): boolean {
  if (responseUrl === '') return true;
  try {
    return new URL(responseUrl).pathname === NEW_CLUB_COVER_ROUTE;
  } catch {
    return false;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isCover(value: unknown): value is ClubCoverDTO {
  return isRecord(value) && typeof value.coverMediaId === 'string' && typeof value.coverUrl === 'string';
}
