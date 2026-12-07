import { CatalogErrors, CATALOG_SOURCE_TIMEOUT_MS } from '@literaclubs/catalog';
import { Result } from '@literaclubs/shared';

/**
 * Reads JSON from an external book source. `null` on a 404 (or any status in `absentStatuses`); CATALOG_SOURCE_UNAVAILABLE on a
 * timeout, a network error, any other non-2xx status or a body that is not JSON.
 */
export async function fetchSourceJson(
  url: string,
  headers: Record<string, string> = {},
  absentStatuses: readonly number[] = [404],
): Promise<Result<unknown | null>> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json', ...headers },
      signal: AbortSignal.timeout(CATALOG_SOURCE_TIMEOUT_MS),
    });
  } catch {
    return Result.fail(CatalogErrors.CATALOG_SOURCE_UNAVAILABLE);
  }

  if (absentStatuses.includes(response.status)) return Result.ok(null);
  if (!response.ok)
    return Result.fail(CatalogErrors.CATALOG_SOURCE_UNAVAILABLE);

  try {
    return Result.ok<unknown>(await response.json());
  } catch {
    return Result.fail(CatalogErrors.CATALOG_SOURCE_UNAVAILABLE);
  }
}
