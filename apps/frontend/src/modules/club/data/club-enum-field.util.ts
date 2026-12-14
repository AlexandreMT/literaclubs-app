import { Result } from '@literaclubs/shared';

/** A form field rule for a value that must be one of `values`, failing with `code` otherwise. */
export function enumField<T extends string>(values: readonly T[], code: string) {
  return {
    tryCreate(raw: string): Result<{ value: T }> {
      const match = values.find((value) => value === raw);
      return match === undefined ? Result.fail(code) : Result.ok({ value: match });
    },
  };
}
