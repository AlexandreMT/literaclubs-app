import { Result, ValueObject, ValueObjectConfig } from '../base';
import { DateOnly } from './date-only.vo';

export const DEFAULT_TIME_ZONE = 'America/Sao_Paulo';

const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const LOCAL_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MILLISECONDS_PER_MINUTE = 60 * 1000;
const MILLISECONDS_PER_DAY = 24 * 60 * MILLISECONDS_PER_MINUTE;

const IANA_ZONE_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_/+-]*$/;

/** Validated IANA time zone name (never a fixed offset) with UTC-to-local calendar date conversion. */
export class TimeZone extends ValueObject<string, ValueObjectConfig> {
  private static readonly INVALID_TIME_ZONE = 'INVALID_TIME_ZONE';
  private static readonly INVALID_LOCAL_DATE_TIME = 'INVALID_LOCAL_DATE_TIME';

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

  /** `HH:mm` (24 h) of the instant in this zone. */
  public localTimeOf(instant: Date): string {
    const parts = this.partsOf(instant);
    return `${parts.hour}:${parts.minute}`;
  }

  /**
   * The wall-clock `date` (`YYYY-MM-DD`) and `time` (`HH:mm`) in this zone as a UTC instant. A time inside a
   * daylight-saving gap moves forward by the gap; a repeated time takes the earlier instant.
   */
  public instantOf(date: string, time: string): Result<Date> {
    const timeMatch = typeof time === 'string' ? LOCAL_TIME_PATTERN.exec(time) : null;
    const isDateShape = typeof date === 'string' && LOCAL_DATE_PATTERN.test(date);
    const dateResult = isDateShape ? DateOnly.tryCreate(date) : null;
    if (!timeMatch || !dateResult || dateResult.isFailure) {
      return Result.fail(TimeZone.INVALID_LOCAL_DATE_TIME);
    }

    const wallClockAsUtc =
      dateResult.instance.asDate.getTime() +
      (Number(timeMatch[1]) * 60 + Number(timeMatch[2])) * MILLISECONDS_PER_MINUTE;
    // The offsets a day before and after surround any transition on that day; each yields a candidate that
    // is real only if the zone is really at that offset at the candidate instant.
    const offsetBefore = this.offsetAt(wallClockAsUtc - MILLISECONDS_PER_DAY);
    const offsetAfter = this.offsetAt(wallClockAsUtc + MILLISECONDS_PER_DAY);
    const realCandidates = [offsetBefore, offsetAfter]
      .map((offset) => ({ offset, instant: wallClockAsUtc - offset }))
      .filter((candidate) => this.offsetAt(candidate.instant) === candidate.offset)
      .map((candidate) => candidate.instant);

    // No real candidate means a gap: the pre-gap offset lands after it.
    const instant = realCandidates.length > 0 ? Math.min(...realCandidates) : wallClockAsUtc - offsetBefore;
    return Result.ok(new Date(instant));
  }

  /** Offset of this zone from UTC at the instant, in milliseconds. */
  private offsetAt(epochMs: number): number {
    const parts = this.partsOf(new Date(epochMs));
    const localAsUtc = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
      Number(parts.second),
    );
    return localAsUtc - Math.floor(epochMs / 1000) * 1000;
  }

  private partsOf(instant: Date): Record<string, string> {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: this.value,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(instant);

    return Object.fromEntries(parts.map((part) => [part.type, part.value]));
  }
}
