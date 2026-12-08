import { DateOnly, Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import { ProgressValue, ReadingProgress } from './reading-progress.vo';
import { ReadingProgressSource } from './reading-progress-source.enum';
import { parseEnum, requiredId } from './reading.entity';
import { TotalPages } from './total-pages.vo';

export interface ReadingProgressEntryProps extends EntityProps {
  readingId: string;
  accountId: string;
  progress: ProgressValue;
  totalPages?: number;
  source: ReadingProgressSource;
  recordedAt: Date;
  localDate: string;
}

function parseRecordedAt(raw: unknown): Result<Date> {
  if (!(raw instanceof Date) || Number.isNaN(raw.getTime())) {
    return Result.fail(LibraryErrors.PROGRESS_INVALID);
  }
  return Result.ok(new Date(raw.getTime()));
}

function parseOptionalTotalPages(raw: number | null | undefined): Result<TotalPages | null> {
  if (raw === undefined || raw === null) {
    return Result.ok<TotalPages | null>(null);
  }
  return TotalPages.tryCreate(raw);
}

/** Append-only snapshot of an open reading's absolute progress at a point in time. */
export class ReadingProgressEntry extends Entity<ReadingProgressEntry, ReadingProgressEntryProps> {
  private constructor(props: ReadingProgressEntryProps) {
    super(props);
  }

  static create(props: ReadingProgressEntryProps): ReadingProgressEntry {
    const result = ReadingProgressEntry.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: ReadingProgressEntryProps): Result<ReadingProgressEntry> {
    const id = Id.tryCreate(props.id);
    const readingId = requiredId(props.readingId);
    const accountId = requiredId(props.accountId);
    const progress = ReadingProgress.tryCreate(props.progress);
    const totalPages = parseOptionalTotalPages(props.totalPages);
    const source = parseEnum(ReadingProgressSource, props.source, LibraryErrors.PROGRESS_INVALID);
    const recordedAt = parseRecordedAt(props.recordedAt);
    const localDate = DateOnly.tryCreate(props.localDate);

    const fields = Result.combine([id, readingId, accountId, progress, totalPages, source, recordedAt, localDate]);
    if (fields.isFailure) {
      return Result.fail(fields.errors!);
    }

    return Result.ok(
      new ReadingProgressEntry({
        ...props,
        id: id.instance.value,
        readingId: readingId.instance.value,
        accountId: accountId.instance.value,
        progress: { ...progress.instance.value },
        totalPages: totalPages.instance?.value,
        source: source.instance,
        recordedAt: recordedAt.instance,
        localDate: localDate.instance.value,
        createdAt: props.createdAt ?? recordedAt.instance,
        updatedAt: props.updatedAt ?? recordedAt.instance,
      }),
    );
  }

  get readingId(): string {
    return this.props.readingId;
  }

  get accountId(): string {
    return this.props.accountId;
  }

  get progress(): ProgressValue {
    return { ...this.props.progress };
  }

  get totalPages(): number | undefined {
    return this.props.totalPages;
  }

  get source(): ReadingProgressSource {
    return this.props.source;
  }

  get recordedAt(): Date {
    return new Date(this.props.recordedAt.getTime());
  }

  get localDate(): string {
    return this.props.localDate;
  }
}
