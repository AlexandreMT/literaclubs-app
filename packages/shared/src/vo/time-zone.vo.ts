import { Result, ValueObject, ValueObjectConfig } from '../base';
import { DateOnly } from './date-only.vo';

export const DEFAULT_TIME_ZONE = 'America/Sao_Paulo';

const IANA_ZONE_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_/+-]*$/;

/** Validated IANA time zone name (never a fixed offset) with UTC-to-local calendar date conversion. */
export class TimeZone extends ValueObject<string, ValueObjectConfig> {
  private static readonly INVALID_TIME_ZONE = 'INVALID_TIME_ZONE';

  private constructor(value: string, config?: ValueObjectConfig) {
    super(value, config);
  }

  public static create(value: string, config?: ValueObjectConfig): TimeZone {
    const result = TimeZone.tryCreate(value, config);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  public static tryCreate(value: string, config?: ValueObjectConfig): Result<TimeZone> {
    if (typeof value !== 'string') {
      return Result.fail(TimeZone.INVALID_TIME_ZONE);
    }

    const trimmed = value.trim();
    if (!IANA_ZONE_NAME_PATTERN.test(trimmed)) {
      return Result.fail(TimeZone.INVALID_TIME_ZONE);
    }

    try {
      new Intl.DateTimeFormat('en-US', { timeZone: trimmed });
      return Result.ok(new TimeZone(trimmed, config));
    } catch {
      return Result.fail(TimeZone.INVALID_TIME_ZONE);
    }
  }

  public static resolveOrDefault(value?: string | null): TimeZone {
    if (typeof value !== 'string') {
      return TimeZone.create(DEFAULT_TIME_ZONE);
    }
    const parsed = TimeZone.tryCreate(value);
    return parsed.isOk ? parsed.instance : TimeZone.create(DEFAULT_TIME_ZONE);
  }

  public localDateOf(instant: Date): string {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: this.value,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(instant);

    const year = parts.find((part) => part.type === 'year')?.value;
    const month = parts.find((part) => part.type === 'month')?.value;
    const day = parts.find((part) => part.type === 'day')?.value;

    return DateOnly.create(`${year}-${month}-${day}`).value;
  }
}
