import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { isLibraryErrorCode, LibraryErrors } from '@literaclubs/library';
import { PartialDateErrors, Result } from '@literaclubs/shared';
import { unexpectedError } from '../../../shared/errors';

/** Shared value-object codes surfaced by library commands and path/query validation. */
const SHARED_CODES: readonly string[] = [
  'INVALID_ID',
  PartialDateErrors.INVALID_PARTIAL_DATE,
  'INVALID_POSITIVE_INTEGER',
];

const STATUS_OF: Partial<Record<string, HttpStatus>> = {
  [LibraryErrors.BOOK_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [LibraryErrors.READING_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [LibraryErrors.QUOTE_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [LibraryErrors.WORK_NOT_FOUND]: HttpStatus.NOT_FOUND,
  [LibraryErrors.BOOK_ALREADY_IN_LIBRARY]: HttpStatus.CONFLICT,
  [LibraryErrors.OPEN_READING_EXISTS]: HttpStatus.CONFLICT,
  [LibraryErrors.READING_REOPEN_NOT_ALLOWED]: HttpStatus.CONFLICT,
  [LibraryErrors.SHELF_WITH_OPEN_READING]: HttpStatus.CONFLICT,
};

export function isKnownLibraryCode(code: string): boolean {
  return isLibraryErrorCode(code) || SHARED_CODES.includes(code);
}

/**
 * Translates library and shared VO error codes into Nest HTTP exceptions, logging any unknown or raw
 * infrastructure failure and answering 500 `UNEXPECTED_ERROR` instead of leaking it.
 */
export function libraryExceptionOf(
  logger: Logger,
  errors: readonly string[],
  details?: unknown[],
): HttpException {
  if (errors.length === 0 || !errors.every(isKnownLibraryCode)) {
    return unexpectedError(logger, 'Unexpected library failure', errors);
  }

  const payload =
    details !== undefined
      ? { message: [...errors], details }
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

export function unwrapLibraryResult<T>(logger: Logger, result: Result<T>): T {
  if (result.isFailure) {
    throw libraryExceptionOf(logger, result.errors ?? []);
  }
  return result.instance;
}
