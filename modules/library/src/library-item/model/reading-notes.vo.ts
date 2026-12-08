import { Result, Text } from '@literaclubs/shared';
import { NOTES_MAX_LENGTH } from '../../library.constant';
import { LibraryErrors } from '../../library.errors';

export class ReadingNotes extends Text {
  protected static override readonly TOO_LONG: string = LibraryErrors.NOTES_TOO_LONG;
  protected static override readonly DEFAULT_MIN_LENGTH: number = 0;
  protected static override readonly DEFAULT_MAX_LENGTH: number = NOTES_MAX_LENGTH;

  public static override tryCreate(value: string): Result<ReadingNotes> {
    return super.tryCreate(value) as Result<ReadingNotes>;
  }
}
