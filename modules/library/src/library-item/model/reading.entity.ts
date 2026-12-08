import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import { Rating } from './rating.vo';
import { ReadingDate } from './reading-date.vo';
import { ReadingNotes } from './reading-notes.vo';
import { ReadingPeriod } from './reading-period.service';
import { ProgressValue, ReadingProgress } from './reading-progress.vo';
import { ReadingStatus, isOpenStatus } from './reading-status.enum';
import { TotalPages } from './total-pages.vo';
import { Visibility } from './visibility.enum';

export interface ReadingProps extends EntityProps {
  status: ReadingStatus;
  editionId?: string;
  totalPages?: number;
  startedOn?: string;
  finishedOn?: string;
  progress?: ProgressValue;
  rating?: number;
  ratingVisibility: Visibility;
  notes?: string;
  clubId?: string;
  clubReadingId?: string;
  statusChangedAt?: Date;
}

export function requiredId(raw: string | null | undefined): Result<Id> {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return Result.fail('INVALID_ID');
  }
  return Id.tryCreate(raw);
}

export function optionalId(raw: string | null | undefined): Result<Id | null> {
  if (raw === undefined || raw === null) {
    return Result.ok<Id | null>(null);
  }
  if (typeof raw !== 'string') {
    return Result.fail('INVALID_ID');
  }
  if (raw.trim() === '') {
    return Result.ok<Id | null>(null);
  }
  return Id.tryCreate(raw);
}

export function parseEnum<T extends string>(enumObject: Record<string, T>, raw: unknown, errorCode: string): Result<T> {
  const match = Object.values(enumObject).find((candidate) => candidate === raw);
  return match === undefined ? Result.fail(errorCode) : Result.ok(match);
}

function optionalValue<Raw, Out>(
  raw: Raw | null | undefined,
  tryCreate: (value: Raw) => Result<Out>,
): Result<Out | null> {
  if (raw === undefined || raw === null) {
    return Result.ok<Out | null>(null);
  }
  return tryCreate(raw);
}

function optionalNotes(raw: string | null | undefined): Result<string | null> {
  if (raw === undefined || raw === null) {
    return Result.ok<string | null>(null);
  }
  const parsed = ReadingNotes.tryCreate(raw);
  if (parsed.isFailure) {
    return Result.fail(parsed.errors!);
  }
  const normalized = parsed.instance.value;
  return Result.ok<string | null>(normalized === '' ? null : normalized);
}

function hasIdValue(raw: string | null | undefined): boolean {
  if (raw === undefined || raw === null) {
    return false;
  }
  return typeof raw !== 'string' || raw.trim() !== '';
}

function validateClubLink(clubId: string | null | undefined, clubReadingId: string | null | undefined): Result<void> {
  const hasClub = hasIdValue(clubId);
  const hasClubReading = hasIdValue(clubReadingId);
  if (hasClub !== hasClubReading) {
    return Result.fail(LibraryErrors.CLUB_LINK_INVALID);
  }
  return Result.ok();
}

/** A single reading attempt of a book within a member's library item. */
export class Reading extends Entity<Reading, ReadingProps> {
  private constructor(props: ReadingProps) {
    super(props);
  }

  static create(props: ReadingProps): Reading {
    const result = Reading.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: ReadingProps): Result<Reading> {
    const id = Id.tryCreate(props.id);
    const status = parseEnum(ReadingStatus, props.status, LibraryErrors.READING_STATUS_INVALID);
    const editionId = optionalId(props.editionId);
    const totalPages = optionalValue(props.totalPages, TotalPages.tryCreate);
    const startedOn = optionalValue(props.startedOn, ReadingDate.tryCreate);
    const finishedOn = optionalValue(props.finishedOn, ReadingDate.tryCreate);
    const progress = optionalValue(props.progress, ReadingProgress.tryCreate);
    const rating = optionalValue(props.rating, Rating.tryCreate);
    const ratingVisibility = parseEnum(Visibility, props.ratingVisibility, LibraryErrors.VISIBILITY_INVALID);
    const notes = optionalNotes(props.notes);
    const clubId = optionalId(props.clubId);
    const clubReadingId = optionalId(props.clubReadingId);
    const clubLink = validateClubLink(props.clubId, props.clubReadingId);

    const fields = Result.combine([
      id,
      status,
      editionId,
      totalPages,
      startedOn,
      finishedOn,
      progress,
      rating,
      ratingVisibility,
      notes,
      clubId,
      clubReadingId,
      clubLink,
    ]);
    if (fields.isFailure) {
      return Result.fail(fields.errors!);
    }

    const errors: string[] = [];
    const startValue = startedOn.instance?.value;
    const finishValue = finishedOn.instance?.value;

    if (!ReadingPeriod.isOrdered(startValue, finishValue)) {
      errors.push(LibraryErrors.READING_DATES_OUT_OF_ORDER);
    }

    if (status.instance === ReadingStatus.FINISHED && startValue !== undefined && finishValue === undefined) {
      errors.push(LibraryErrors.READING_FINISH_DATE_REQUIRED);
    }

    if (status.instance === ReadingStatus.READING && startValue === undefined) {
      errors.push(LibraryErrors.READING_START_REQUIRED);
    }

    if (progress.instance?.kind === 'page') {
      if (totalPages.instance === null) {
        errors.push(LibraryErrors.PROGRESS_PAGE_NEEDS_TOTAL);
      } else if (progress.instance.value.value > totalPages.instance.value) {
        errors.push(LibraryErrors.PROGRESS_PAGE_OVER_TOTAL);
      }
    }

    if (errors.length > 0) {
      return Result.fail(errors);
    }

    const now = new Date();
    const createdAt = props.createdAt ?? now;
    const updatedAt = props.updatedAt ?? createdAt;
    const statusChangedAt = props.statusChangedAt ?? createdAt;

    return Result.ok(
      new Reading({
        ...props,
        id: id.instance.value,
        status: status.instance,
        editionId: editionId.instance?.value,
        totalPages: totalPages.instance?.value,
        startedOn: startValue,
        finishedOn: finishValue,
        progress: progress.instance ? { ...progress.instance.value } : undefined,
        rating: rating.instance?.value,
        ratingVisibility: ratingVisibility.instance,
        notes: notes.instance ?? undefined,
        clubId: clubId.instance?.value,
        clubReadingId: clubReadingId.instance?.value,
        createdAt,
        updatedAt,
        statusChangedAt,
      }),
    );
  }

  get status(): ReadingStatus {
    return this.props.status;
  }

  get editionId(): string | undefined {
    return this.props.editionId;
  }

  get totalPages(): number | undefined {
    return this.props.totalPages;
  }

  get startedOn(): string | undefined {
    return this.props.startedOn;
  }

  get finishedOn(): string | undefined {
    return this.props.finishedOn;
  }

  get progress(): ProgressValue | undefined {
    return this.props.progress ? { ...this.props.progress } : undefined;
  }

  get rating(): number | undefined {
    return this.props.rating;
  }

  get ratingVisibility(): Visibility {
    return this.props.ratingVisibility;
  }

  get notes(): string | undefined {
    return this.props.notes;
  }

  get clubId(): string | undefined {
    return this.props.clubId;
  }

  get clubReadingId(): string | undefined {
    return this.props.clubReadingId;
  }

  get statusChangedAt(): Date {
    return this.props.statusChangedAt!;
  }

  get isOpen(): boolean {
    return isOpenStatus(this.props.status);
  }

  get isUndated(): boolean {
    return this.props.startedOn === undefined && this.props.finishedOn === undefined;
  }
}
