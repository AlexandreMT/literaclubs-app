import { InternalServerErrorException, type Logger } from '@nestjs/common';

/** The code of every unexpected failure: the client learns only that it failed, never how. */
export const UNEXPECTED_ERROR = 'UNEXPECTED_ERROR';

/**
 * Logs what failed (the raw text, a database message included, stays in the server log) and returns the 500 to
 * throw, whose body carries only `UNEXPECTED_ERROR`: `throw unexpectedError(this.logger, 'Could not …', errors)`.
 */
export function unexpectedError(
  logger: Logger,
  context: string,
  errors: readonly string[],
): InternalServerErrorException {
  logger.error(`${context}: ${errors.join(', ')}`);
  return new InternalServerErrorException({ message: [UNEXPECTED_ERROR] });
}
