import { Id, Result } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import { ReadingDate } from '../../library-item';

/** Pure input-parsing helpers shared across library command use cases. */
export class LibraryCommandInput {
  static requireId(raw: string): Result<string> {
    if (typeof raw !== 'string' || raw.trim() === '') {
      return Result.fail('INVALID_ID');
    }
    const parsed = Id.tryCreate(raw);
    return parsed.isFailure ? parsed.withFail : Result.ok(parsed.instance.value);
  }

  static optionalId(raw: string | undefined): Result<string | null> {
    if (raw === undefined) {
      return Result.ok<string | null>(null);
    }
    if (typeof raw !== 'string') {
      return Result.fail('INVALID_ID');
    }
    if (raw.trim() === '') {
      return Result.ok<string | null>(null);
    }
    const parsed = Id.tryCreate(raw);
    return parsed.isFailure ? parsed.withFail : Result.ok<string | null>(parsed.instance.value);
  }

  static validateReadingDate(raw: string, now: Date): Result<string> {
    const parsed = ReadingDate.tryCreate(raw);
    if (parsed.isFailure) {
      return parsed.withFail;
    }
    if (parsed.instance.isInFutureOf(now)) {
      return Result.fail(LibraryErrors.READING_DATE_IN_FUTURE);
    }
    return Result.ok(parsed.instance.value);
  }
}
