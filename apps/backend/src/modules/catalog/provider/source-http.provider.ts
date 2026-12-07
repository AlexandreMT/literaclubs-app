import { Logger } from '@nestjs/common';
import { CatalogErrors, CATALOG_SOURCE_TIMEOUT_MS } from '@literaclubs/catalog';
import { Result } from '@literaclubs/shared';

const logger = new Logger('CatalogSource');

/** Host only: the query string may hold what the user typed and the headers carry the contact address. */
function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return 'unknown-host';
  }
}

// DOMException (abort, timeout) is not always an `Error` instance, so read the name structurally.
function errorName(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'name' in error &&
    typeof error.name === 'string'
  ) {
    return error.name;
  }
  return 'unknown error';
}

function unavailable(url: string, reason: string): Result<never> {
  logger.warn(`Book source ${hostOf(url)} unavailable: ${reason}`);
  return Result.fail(CatalogErrors.CATALOG_SOURCE_UNAVAILABLE);
}

/**
 * Reads JSON from an external book source. `null` on a 404 (or any status in `absentStatuses`); CATALOG_SOURCE_UNAVAILABLE on a
 * timeout, a network error, any other non-2xx status or a body that is not JSON (each logged as a warning, host and cause only).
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
  } catch (error) {
    return unavailable(url, errorName(error));
  }

  if (absentStatuses.includes(response.status)) return Result.ok(null);
  if (!response.ok) return unavailable(url, `status ${response.status}`);

  try {
    return Result.ok<unknown>(await response.json());
  } catch {
    return unavailable(url, 'response is not JSON');
  }
}
