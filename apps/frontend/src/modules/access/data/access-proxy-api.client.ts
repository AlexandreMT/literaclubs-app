import { isPlatformPermission, type PlatformPermission } from '@literaclubs/shared';
import { apiUrl } from '@/modules/account/data/api-url';

/** The `GET /me/access` body: the platform keys as strings (a key this build does not know is dropped). */
export function isMyAccess(value: unknown): value is { platform: string[] } {
  if (typeof value !== 'object' || value === null || !('platform' in value)) return false;
  const { platform } = value;
  return Array.isArray(platform) && platform.every((key) => typeof key === 'string');
}

/**
 * The platform permissions for the proxy, which has the session token but no request context for
 * `authenticatedFetch`. Null when they cannot be read (API down, session refused, unexpected body): the page
 * then decides, through its layout.
 */
export async function fetchPlatformPermissions(token: string): Promise<PlatformPermission[] | null> {
  try {
    const response = await fetch(apiUrl('/me/access'), {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) return null;
    const body: unknown = await response.json();
    return isMyAccess(body) ? body.platform.filter(isPlatformPermission) : null;
  } catch {
    return null;
  }
}
