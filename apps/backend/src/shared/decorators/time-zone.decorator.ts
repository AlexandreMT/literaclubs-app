import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export const TIME_ZONE_HEADER = 'x-time-zone';

export function extractTimeZoneHeader(
  headers?: Record<string, string | string[] | undefined>,
): string | undefined {
  const raw = headers?.[TIME_ZONE_HEADER];
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (Array.isArray(raw)) {
    const first = raw
      .map((item) => item.trim())
      .find((item) => item.length > 0);
    return first;
  }
  return undefined;
}

/** Reads the client IANA time zone from the `X-Time-Zone` request header (undefined when absent). */
export const ClientTimeZone = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined => {
    const request = ctx.switchToHttp().getRequest<Request>();
    return extractTimeZoneHeader(request.headers);
  },
);
