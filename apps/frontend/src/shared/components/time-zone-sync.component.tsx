'use client';

import { useEffect } from 'react';
import { TIME_ZONE_COOKIE } from '@/shared/api/api.constant';

const ONE_YEAR_IN_SECONDS = 60 * 60 * 24 * 365;

function readBrowserCookie(name: string): string | undefined {
  return document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${name}=`))
    ?.slice(name.length + 1);
}

/** Syncs the browser IANA time zone into a lightweight cookie so server-side API calls send `X-Time-Zone`. */
export function TimeZoneSync(): null {
  useEffect(() => {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!timeZone) return;

    const encoded = encodeURIComponent(timeZone);
    if (readBrowserCookie(TIME_ZONE_COOKIE) === encoded) return;

    document.cookie = `${TIME_ZONE_COOKIE}=${encoded}; Path=/; Max-Age=${ONE_YEAR_IN_SECONDS}; SameSite=Lax`;
  }, []);

  return null;
}
