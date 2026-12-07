import { Id, Result } from '@literaclubs/shared';

/** Field checks the catalog entities share. */
export class CatalogFields {
  /** A blank or missing optional text is absent (ok with null); anything else must pass its VO. */
  static optional<T>(raw: string | null | undefined, tryCreate: (text: string) => Result<T>): Result<T | null> {
    if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) return Result.ok(null);
    return tryCreate(raw);
  }

  /** An id that must be given: unlike `Id.tryCreate`, a missing one is not replaced by a new uuid. */
  static requiredId(raw: string | null | undefined): Result<Id> {
    return typeof raw === 'string' && raw.trim() !== '' ? Id.tryCreate(raw) : Result.fail('INVALID_ID');
  }
}
