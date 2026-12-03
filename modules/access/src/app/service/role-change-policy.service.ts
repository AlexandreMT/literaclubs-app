import { Result } from '@literaclubs/shared';
import { AccessErrors } from '../../access.errors';
import type { Role } from '../../role';
import type { ConfirmationNeed } from './access-effect.service';

/** The checks every change to a role goes through, whichever use case makes it. */
export class RoleChangePolicy {
  /** The role a lookup returned, or ROLE_NOT_FOUND when there is none. */
  static found(lookup: Result<Role | null>): Result<Role> {
    if (lookup.isFailure) return Result.fail(lookup.errors!);
    return lookup.instance ? Result.ok(lookup.instance) : Result.fail(AccessErrors.ROLE_NOT_FOUND);
  }

  /** The version the caller read must be a positive integer and still be the stored one. */
  static ensureVersion(role: Role, expectedVersion: unknown): Result<number> {
    if (typeof expectedVersion !== 'number' || !Number.isInteger(expectedVersion) || expectedVersion < 1) {
      return Result.fail(AccessErrors.ROLE_VERSION_INVALID);
    }
    if (expectedVersion !== role.version) return Result.fail(AccessErrors.ROLE_VERSION_CONFLICT);
    return Result.ok(expectedVersion);
  }

  /** A change that needs confirmation goes through only with `confirmed` exactly `true`. */
  static ensureConfirmed(confirmation: ConfirmationNeed, confirmed: unknown): Result<void> {
    if (confirmation.required && confirmed !== true) return Result.fail(AccessErrors.CONFIRMATION_REQUIRED);
    return Result.ok();
  }
}
