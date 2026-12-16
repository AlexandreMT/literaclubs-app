import { NextResponse, type NextRequest } from 'next/server';
import { forwardMaterial } from '@/modules/club/data/club-reading-api.client';
import { DEFAULT_API_ERROR } from '@/shared/api/api.constant';
import type { ApiResult } from '@/shared/api/authenticated-api.client';

// A route handler, not a Server Action: Server Actions cap the body at 1 MB, and the browser reads the upload
// progress from `XMLHttpRequest`. The proxy still requires a session on this path.

type Context = { params: Promise<{ slug: string; readingSlug: string }> };

export async function POST(request: NextRequest, { params }: Context): Promise<NextResponse> {
  const form = await readForm(request);
  const file = form?.get('file');
  const url = form?.get('url');
  const hasFile = file instanceof File;
  const hasLink = typeof url === 'string' && url.trim() !== '';
  if (form === null || (!hasFile && !hasLink)) return badRequest();

  const { slug, readingSlug } = await params;
  return answer(await forwardMaterial(slug, readingSlug, form));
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
