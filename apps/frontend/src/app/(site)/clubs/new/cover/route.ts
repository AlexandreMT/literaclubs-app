import { NextResponse, type NextRequest } from 'next/server';
import { forwardCover, removeCover } from '@/modules/club/data/club-api.client';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import type { ApiResult } from '@/shared/api/authenticated-api.client';

// A route handler, not a Server Action: Server Actions cap the body at 1 MB, and the browser reads the upload
// progress from `XMLHttpRequest`. The proxy still requires a session on this path.

export async function POST(request: NextRequest): Promise<NextResponse> {
  const form = await readForm(request);
  const clubId = form?.get('clubId');
  const file = form?.get('file');
  if (typeof clubId !== 'string' || clubId === '' || !(file instanceof File)) return badRequest();

  return answer(await forwardCover(clubId, file));
}

export async function DELETE(request: NextRequest): Promise<NextResponse> {
  const clubId = request.nextUrl.searchParams.get('clubId');
  if (clubId === null || clubId === '') return badRequest();

  return answer(await removeCover(clubId));
}

async function readForm(request: NextRequest): Promise<FormData | null> {
  try {
    return await request.formData();
  } catch {
    return null;
  }
}

function badRequest(): NextResponse {
  return NextResponse.json({ ok: false, errors: [DEFAULT_API_ERROR], details: [] }, { status: 400 });
}

function answer<T>(result: ApiResult<T>): NextResponse {
  if (result.ok) return NextResponse.json({ ok: true, data: result.data });
  // Status 0 is an unreachable API: answer 502 rather than an invalid HTTP status.
  const status = result.status === 0 ? 502 : result.status;
  return NextResponse.json({ ok: false, errors: result.errors, details: result.details }, { status });
}
