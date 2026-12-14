import {
  ArgumentsHost,
  BadRequestException,
  Catch,
  ConflictException,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import {
  CLUB_GENRES_MAX,
  ClubErrors,
  isClubErrorCode,
} from '@literaclubs/club';
import {
  IMAGE_MAX_BYTES,
  isMediaErrorCode,
  MediaErrors,
} from '@literaclubs/media';
import {
  CountryCodeErrors,
  LanguageCodeErrors,
  Result,
} from '@literaclubs/shared';
import { ApiExceptionFilter, unexpectedError } from '../../../shared/errors';

/** Shared value-object codes surfaced by the club commands. */
const SHARED_CODES: readonly string[] = [
  'INVALID_ID',
  LanguageCodeErrors.INVALID_LANGUAGE_CODE,
  CountryCodeErrors.INVALID_COUNTRY_CODE,
  'INVALID_TIME_ZONE',
];

const STATUS_OF: Partial<Record<string, HttpStatus>> = {
  [ClubErrors.CLUB_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [MediaErrors.MEDIA_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [ClubErrors.CLUB_DRAFT_EXISTS]: HttpStatus.CONFLICT,
  [ClubErrors.CLUB_SLUG_TAKEN]: HttpStatus.CONFLICT,
  [ClubErrors.CLUB_NOT_DRAFT]: HttpStatus.CONFLICT,
};

export function isKnownClubCode(code: string): boolean {
  return (
    isClubErrorCode(code) ||
    isMediaErrorCode(code) ||
    SHARED_CODES.includes(code)
  );
}

/** The parameters a code always carries when the caller gives none. */
function defaultDetailsOf(errors: readonly string[]): unknown[] | undefined {
  if (errors.includes(ClubErrors.CLUB_GENRE_LIMIT)) {
    return [{ max: CLUB_GENRES_MAX }];
  }
  if (errors.includes(MediaErrors.IMAGE_TOO_LARGE)) {
    return [{ maxBytes: IMAGE_MAX_BYTES }];
  }
  return undefined;
}

/**
 * Translates club, media and shared VO error codes into Nest HTTP exceptions, logging any unknown or raw
 * infrastructure failure and answering 500 `UNEXPECTED_ERROR` instead of leaking it.
 */
export function clubExceptionOf(
  logger: Logger,
  errors: readonly string[],
  details?: unknown[],
): HttpException {
  if (errors.length === 0 || !errors.every(isKnownClubCode)) {
    return unexpectedError(logger, 'Unexpected club failure', errors);
  }

  const parameters = details ?? defaultDetailsOf(errors);
  const payload =
    parameters !== undefined
      ? { message: [...errors], details: parameters }
      : { message: [...errors] };

  const status = errors
    .map((code) => STATUS_OF[code])
    .find((found) => found !== undefined);

  if (status === HttpStatus.NOT_FOUND) {
    return new NotFoundException(payload);
  }
  if (status === HttpStatus.CONFLICT) {
    return new ConflictException(payload);
  }
  return new BadRequestException(payload);
}

export function unwrapClubResult<T>(logger: Logger, result: Result<T>): T {
  if (result.isFailure) {
    throw clubExceptionOf(logger, result.errors ?? []);
  }
  return result.instance;
}

/**
 * Multer cuts a file over `IMAGE_MAX_BYTES` with a 413; the cover route answers it as 400 `IMAGE_TOO_LARGE`
 * with `{ maxBytes }`, the same code the image store uses, so the frontend reads one code for one problem.
 */
@Catch(PayloadTooLargeException)
export class ImageTooLargeFilter implements ExceptionFilter {
  private readonly body = new ApiExceptionFilter();

  catch(_exception: PayloadTooLargeException, host: ArgumentsHost): void {
    this.body.catch(
      new BadRequestException({
        message: [MediaErrors.IMAGE_TOO_LARGE],
        details: [{ maxBytes: IMAGE_MAX_BYTES }],
      }),
      host,
    );
  }
}
