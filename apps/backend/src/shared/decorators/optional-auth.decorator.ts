import { SetMetadata } from '@nestjs/common';

export const OPTIONAL_AUTH_ROUTE = 'optionalAuthRoute';

/**
 * Marks a route open to anonymous callers that still recognises a signed-in viewer:
 * a valid token fills `@CurrentUser()`, a missing or invalid one leaves it empty.
 * Use it alone; do not combine it with `@Public()` on the same handler.
 */
export const OptionalAuth = () => SetMetadata(OPTIONAL_AUTH_ROUTE, true);
