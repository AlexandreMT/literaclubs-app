import { Result, Text } from '@literaclubs/shared';
import { QUOTE_TEXT_MAX_LENGTH } from '../../library.constant';
import { LibraryErrors } from '../../library.errors';

/** Trimmed, non-empty quote passage capped at `QUOTE_TEXT_MAX_LENGTH`. */
export class QuoteText extends Text {
  protected static override readonly TOO_SHORT: string = LibraryErrors.QUOTE_TEXT_REQUIRED;
  protected static override readonly TOO_LONG: string = LibraryErrors.QUOTE_TEXT_TOO_LONG;
  protected static override readonly DEFAULT_MIN_LENGTH: number = 1;
  protected static override readonly DEFAULT_MAX_LENGTH: number = QUOTE_TEXT_MAX_LENGTH;

  public static override create(value: string): QuoteText {
    return super.create(value) as QuoteText;
  }

  public static override tryCreate(value: string): Result<QuoteText> {
    return super.tryCreate(value) as Result<QuoteText>;
  }
}
