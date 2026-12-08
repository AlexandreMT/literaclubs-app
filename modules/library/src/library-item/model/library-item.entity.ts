import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import { DisplayedShelf } from './displayed-shelf.enum';
import { LibraryUndo, LibraryUndoValue } from './library-undo.vo';
import { ReadingDate } from './reading-date.vo';
import { ReadingPeriod } from './reading-period.service';
import { ReadingProgressEntry, ReadingProgressEntryProps } from './reading-progress-entry.entity';
import { ReadingProgressSource } from './reading-progress-source.enum';
import { ProgressValue, ReadingProgress } from './reading-progress.vo';
import { ReadingStatus, isOpenStatus } from './reading-status.enum';
import { Reading, ReadingProps, optionalId, parseEnum, requiredId } from './reading.entity';
import { Shelf } from './shelf.enum';
import { Visibility } from './visibility.enum';

export interface LibraryItemProps extends EntityProps {
  accountId: string;
  workId: string;
  shelf?: Shelf;
  preferredEditionId?: string;
  readings: Reading[];
  pendingProgressEntries?: ReadingProgressEntry[];
}

export type Transition = Result<{ book: LibraryItem; undo: LibraryUndoValue | null }>;

const PERCENT_COMPLETE = 100;

const SHELF_TO_DISPLAYED: Record<Shelf, DisplayedShelf> = {
  [Shelf.TO_READ]: DisplayedShelf.TO_READ,
  [Shelf.WISHLIST]: DisplayedShelf.WISHLIST,
};

const STATUS_TO_DISPLAYED: Record<ReadingStatus, DisplayedShelf> = {
  [ReadingStatus.READING]: DisplayedShelf.READING,
  [ReadingStatus.PAUSED]: DisplayedShelf.PAUSED,
  [ReadingStatus.FINISHED]: DisplayedShelf.FINISHED,
  [ReadingStatus.ABANDONED]: DisplayedShelf.ABANDONED,
};

function anchorFirstDay(reading: Reading): string {
  const date = reading.startedOn ?? reading.finishedOn;
  return ReadingDate.create(date!).firstDay;
}

function compareReadingOrder(a: Reading, b: Reading): number {
  if (a.isUndated !== b.isUndated) {
    return a.isUndated ? -1 : 1;
  }

  if (!a.isUndated && !b.isUndated) {
    const dayA = anchorFirstDay(a);
    const dayB = anchorFirstDay(b);
    if (dayA !== dayB) {
      return dayA < dayB ? -1 : 1;
    }
  }

  const timeDiff = a.createdAt.getTime() - b.createdAt.getTime();
  if (timeDiff !== 0) {
    return timeDiff;
  }

  if (a.id === b.id) {
    return 0;
  }
  return a.id < b.id ? -1 : 1;
}

function hasOverlappingReadings(readings: readonly Reading[]): boolean {
  return readings.some((left, index) => readings.slice(index + 1).some((right) => ReadingPeriod.overlaps(left, right)));
}

function validateReadingDate(raw: string, now: Date): Result<string> {
  const parsed = ReadingDate.tryCreate(raw);
  if (parsed.isFailure) {
    return parsed.withFail;
  }
  if (parsed.instance.isInFutureOf(now)) {
    return Result.fail(LibraryErrors.READING_DATE_IN_FUTURE);
  }
  return Result.ok(parsed.instance.value);
}

function resolveOptionalDate(raw: string | undefined, now: Date): Result<string | undefined> {
  return raw === undefined ? Result.ok<string | undefined>(undefined) : validateReadingDate(raw, now);
}

function resolvePatchedDate(
  patchValue: string | null | undefined,
  currentValue: string | undefined,
  now: Date,
): Result<string | undefined> {
  if (patchValue === undefined) {
    return Result.ok(currentValue);
  }
  if (patchValue === null) {
    return Result.ok(undefined);
  }
  return validateReadingDate(patchValue, now);
}

function createReadingWithRequiredId(id: string, props: Omit<ReadingProps, 'id'>): Result<Reading> {
  const parsedId = requiredId(id);
  if (parsedId.isFailure) {
    return parsedId.withFail;
  }
  return Reading.tryCreate({ ...props, id: parsedId.instance.value });
}

function endProgressOf(reading: Reading): ProgressValue {
  return reading.totalPages !== undefined
    ? { kind: 'page', value: reading.totalPages }
    : { kind: 'percent', value: PERCENT_COMPLETE };
}

function sameProgress(left: ProgressValue | undefined, right: ProgressValue | undefined): boolean {
  if (left === undefined && right === undefined) {
    return true;
  }
  if (left === undefined || right === undefined) {
    return false;
  }
  return left.kind === right.kind && left.value === right.value;
}

/** A member's book on their library shelf and all of its reading attempts. */
export class LibraryItem extends Entity<LibraryItem, LibraryItemProps> {
  private constructor(props: LibraryItemProps) {
    super(props);
  }

  static create(props: LibraryItemProps): LibraryItem {
    const result = LibraryItem.tryCreate(props);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(props: LibraryItemProps): Result<LibraryItem> {
    const id = Id.tryCreate(props.id);
    const accountId = requiredId(props.accountId);
    const workId = requiredId(props.workId);
    const shelf =
      props.shelf === undefined || props.shelf === null
        ? Result.ok<Shelf | null>(null)
        : parseEnum(Shelf, props.shelf, LibraryErrors.SHELF_INVALID);
    const preferredEditionId = optionalId(props.preferredEditionId);

    const rawReadings = Array.isArray(props.readings) ? props.readings : [];
    const readingResults = rawReadings.map((reading) =>
      Reading.tryCreate(reading instanceof Reading ? reading.props : (reading as unknown as ReadingProps)),
    );
    const readings = Result.combine(readingResults);

    const rawPendingEntries = Array.isArray(props.pendingProgressEntries) ? props.pendingProgressEntries : [];
    const pendingEntryResults = rawPendingEntries.map((entry) =>
      ReadingProgressEntry.tryCreate(
        entry instanceof ReadingProgressEntry ? entry.props : (entry as unknown as ReadingProgressEntryProps),
      ),
    );
    const pendingEntries = Result.combine(pendingEntryResults);

    const fields = Result.combine([id, accountId, workId, shelf, preferredEditionId, readings, pendingEntries]);
    if (fields.isFailure) {
      return Result.fail(fields.errors!);
    }

    const validatedReadings = readings.instance;
    const validatedShelf = shelf.instance ?? undefined;
    const openCount = validatedReadings.filter((reading) => reading.isOpen).length;
    const errors: string[] = [];

    if (openCount > 1) {
      errors.push(LibraryErrors.OPEN_READING_EXISTS);
    }

    if (openCount > 0 && validatedShelf !== undefined) {
      errors.push(LibraryErrors.SHELF_WITH_OPEN_READING);
    }

    if (validatedShelf === undefined && validatedReadings.length === 0) {
      errors.push(LibraryErrors.BOOK_EMPTY);
    }

    if (hasOverlappingReadings(validatedReadings)) {
      errors.push(LibraryErrors.READING_OVERLAP);
    }

    if (errors.length > 0) {
      return Result.fail(errors);
    }

    return Result.ok(
      new LibraryItem({
        ...props,
        id: id.instance.value,
        accountId: accountId.instance.value,
        workId: workId.instance.value,
        shelf: validatedShelf,
        preferredEditionId: preferredEditionId.instance?.value,
        readings: validatedReadings,
        pendingProgressEntries: pendingEntries.instance,
      }),
    );
  }

  get accountId(): string {
    return this.props.accountId;
  }

  get workId(): string {
    return this.props.workId;
  }

  get shelf(): Shelf | undefined {
    return this.props.shelf;
  }

  get preferredEditionId(): string | undefined {
    return this.props.preferredEditionId;
  }

  get readings(): Reading[] {
    return [...this.props.readings];
  }

  get pendingProgressEntries(): ReadingProgressEntry[] {
    return [...(this.props.pendingProgressEntries ?? [])];
  }

  get openReading(): Reading | undefined {
    return this.props.readings.find((reading) => reading.isOpen);
  }

  get orderedReadings(): Reading[] {
    return [...this.props.readings].sort(compareReadingOrder);
  }

  get displayedShelf(): DisplayedShelf {
    const open = this.openReading;
    if (open !== undefined) {
      return STATUS_TO_DISPLAYED[open.status];
    }

    if (this.props.shelf !== undefined) {
      return SHELF_TO_DISPLAYED[this.props.shelf];
    }

    const ordered = this.orderedReadings;
    const latest = ordered[ordered.length - 1];
    if (latest === undefined) {
      throw new Error(LibraryErrors.BOOK_EMPTY);
    }
    return STATUS_TO_DISPLAYED[latest.status];
  }

  get rereadCount(): number {
    const finishedCount = this.props.readings.filter((reading) => reading.status === ReadingStatus.FINISHED).length;
    return Math.max(0, finishedCount - 1);
  }

  readingById(id: string): Reading | undefined {
    return this.props.readings.find((reading) => reading.id === id);
  }

  numberOf(readingId: string): number {
    const index = this.orderedReadings.findIndex((reading) => reading.id === readingId);
    return index === -1 ? 0 : index + 1;
  }

  moveToShelf(shelf: Shelf, now: Date): Transition {
    const previousShelf = this.props.shelf ?? null;
    const updated = this.cloneWith({ shelf, updatedAt: now });
    if (updated.isFailure) {
      return updated.withFail;
    }

    return Result.ok({
      book: updated.instance,
      undo: { kind: 'restore_shelf', shelf: previousShelf },
    });
  }

  startReading(
    input: {
      readingId: string;
      startedOn: string;
      editionId?: string;
      totalPages?: number;
      clubId?: string;
      clubReadingId?: string;
    },
    now: Date,
  ): Transition {
    if (this.openReading !== undefined) {
      return Result.fail(LibraryErrors.OPEN_READING_EXISTS);
    }

    const startedOn = validateReadingDate(input.startedOn, now);
    if (startedOn.isFailure) {
      return startedOn.withFail;
    }

    const reading = createReadingWithRequiredId(input.readingId, {
      status: ReadingStatus.READING,
      editionId: input.editionId,
      totalPages: input.totalPages,
      startedOn: startedOn.instance,
      ratingVisibility: Visibility.PRIVATE,
      clubId: input.clubId,
      clubReadingId: input.clubReadingId,
      createdAt: now,
      updatedAt: now,
      statusChangedAt: now,
    });

    return this.addExclusiveReading(reading, now);
  }

  markRead(input: { readingId: string; finishedOn?: string }, now: Date): Transition {
    if (this.openReading !== undefined) {
      return Result.fail(LibraryErrors.OPEN_READING_EXISTS);
    }

    const finishedOn = resolveOptionalDate(input.finishedOn, now);
    if (finishedOn.isFailure) {
      return finishedOn.withFail;
    }

    const reading = createReadingWithRequiredId(input.readingId, {
      status: ReadingStatus.FINISHED,
      finishedOn: finishedOn.instance,
      ratingVisibility: Visibility.PRIVATE,
      createdAt: now,
      updatedAt: now,
      statusChangedAt: now,
    });

    return this.addExclusiveReading(reading, now);
  }

  changeStatus(
    readingId: string,
    input: { status: ReadingStatus; finishedOn?: string },
    now: Date,
    localDate: string,
  ): Transition {
    const target = this.readingById(readingId);
    if (target === undefined) {
      return Result.fail(LibraryErrors.READING_NOT_FOUND);
    }

    const parsedStatus = parseEnum(ReadingStatus, input.status, LibraryErrors.READING_STATUS_INVALID);
    if (parsedStatus.isFailure) {
      return parsedStatus.withFail;
    }

    const nextStatus = parsedStatus.instance;
    if (!target.isOpen && isOpenStatus(nextStatus) && this.hasOtherOpenReading(target.id)) {
      return Result.fail(LibraryErrors.READING_REOPEN_NOT_ALLOWED);
    }

    const finishedOnResult = resolveOptionalDate(input.finishedOn, now);
    if (finishedOnResult.isFailure) {
      return finishedOnResult.withFail;
    }

    const nextFinishedOn =
      nextStatus === ReadingStatus.FINISHED ? (finishedOnResult.instance ?? target.finishedOn) : undefined;
    const nextProgress = nextStatus === ReadingStatus.FINISHED ? endProgressOf(target) : target.progress;
    const statusChangedAt = target.status !== nextStatus ? now : target.statusChangedAt;

    const undo: LibraryUndoValue = {
      kind: 'restore_reading',
      readingId: target.id,
      status: target.status,
      progress: target.progress ?? null,
      finishedOn: target.finishedOn ?? null,
    };

    const nextReading = target.cloneWith({
      status: nextStatus,
      progress: nextProgress,
      finishedOn: nextFinishedOn,
      updatedAt: now,
      statusChangedAt,
    });
    if (nextReading.isFailure) {
      return nextReading.withFail;
    }

    let pendingProgressEntries = this.pendingProgressEntries;
    if (
      target.isOpen &&
      nextStatus === ReadingStatus.FINISHED &&
      nextReading.instance.progress !== undefined &&
      !sameProgress(target.progress, nextReading.instance.progress)
    ) {
      const entry = this.buildProgressEntry(
        target.id,
        nextReading.instance.progress,
        nextReading.instance.totalPages,
        ReadingProgressSource.FINISH,
        now,
        localDate,
      );
      if (entry.isFailure) {
        return entry.withFail;
      }
      pendingProgressEntries = [...pendingProgressEntries, entry.instance];
    }

    const readings = this.props.readings.map((reading) => (reading.id === readingId ? nextReading.instance : reading));
    const updated = this.cloneWith({ readings, pendingProgressEntries, updatedAt: now });
    if (updated.isFailure) {
      return updated.withFail;
    }

    return Result.ok({ book: updated.instance, undo });
  }

  updateProgress(readingId: string, progress: ProgressValue, now: Date, localDate: string): Result<LibraryItem> {
    const parsedProgress = ReadingProgress.tryCreate(progress);
    if (parsedProgress.isFailure) {
      return parsedProgress.withFail;
    }

    const target = this.readingById(readingId);
    if (target === undefined) {
      return Result.fail(LibraryErrors.READING_NOT_FOUND);
    }

    const nextReading = target.cloneWith({ progress: parsedProgress.instance.value, updatedAt: now });
    if (nextReading.isFailure) {
      return nextReading.withFail;
    }

    let pendingProgressEntries = this.pendingProgressEntries;
    if (
      target.isOpen &&
      nextReading.instance.progress !== undefined &&
      !sameProgress(target.progress, nextReading.instance.progress)
    ) {
      const entry = this.buildProgressEntry(
        target.id,
        nextReading.instance.progress,
        nextReading.instance.totalPages,
        ReadingProgressSource.UPDATE,
        now,
        localDate,
      );
      if (entry.isFailure) {
        return entry.withFail;
      }
      pendingProgressEntries = [...pendingProgressEntries, entry.instance];
    }

    const readings = this.props.readings.map((reading) => (reading.id === readingId ? nextReading.instance : reading));
    return this.cloneWith({ readings, pendingProgressEntries, updatedAt: now });
  }

  editReading(
    readingId: string,
    patch: {
      editionId?: string | null;
      totalPages?: number | null;
      startedOn?: string | null;
      finishedOn?: string | null;
      progress?: ProgressValue | null;
    },
    now: Date,
    localDate: string,
  ): Result<LibraryItem> {
    const target = this.readingById(readingId);
    if (target === undefined) {
      return Result.fail(LibraryErrors.READING_NOT_FOUND);
    }

    const startedOnResult = resolvePatchedDate(patch.startedOn, target.startedOn, now);
    const finishedOnResult = resolvePatchedDate(patch.finishedOn, target.finishedOn, now);
    const dates = Result.combine([startedOnResult, finishedOnResult]);
    if (dates.isFailure) {
      return dates.withFail;
    }

    const nextEditionId = patch.editionId === undefined ? target.editionId : (patch.editionId ?? undefined);
    const nextTotalPages = patch.totalPages === undefined ? target.totalPages : (patch.totalPages ?? undefined);
    const nextProgress = patch.progress === undefined ? target.progress : (patch.progress ?? undefined);

    const nextReading = target.cloneWith({
      editionId: nextEditionId,
      totalPages: nextTotalPages,
      startedOn: startedOnResult.instance,
      finishedOn: finishedOnResult.instance,
      progress: nextProgress,
      updatedAt: now,
    });
    if (nextReading.isFailure) {
      return nextReading.withFail;
    }

    let pendingProgressEntries = this.pendingProgressEntries;
    if (target.isOpen && !sameProgress(target.progress, nextReading.instance.progress)) {
      const recordedProgress: ProgressValue = nextReading.instance.progress ?? {
        kind: target.progress!.kind,
        value: 0,
      };
      const entry = this.buildProgressEntry(
        target.id,
        recordedProgress,
        nextReading.instance.totalPages,
        ReadingProgressSource.EDIT,
        now,
        localDate,
      );
      if (entry.isFailure) {
        return entry.withFail;
      }
      pendingProgressEntries = [...pendingProgressEntries, entry.instance];
    }

    const nextPreferredEditionId =
      patch.editionId !== undefined && patch.editionId !== null && nextReading.instance.editionId !== undefined
        ? nextReading.instance.editionId
        : this.props.preferredEditionId;

    const readings = this.props.readings.map((reading) => (reading.id === readingId ? nextReading.instance : reading));
    return this.cloneWith({
      readings,
      preferredEditionId: nextPreferredEditionId,
      pendingProgressEntries,
      updatedAt: now,
    });
  }

  updateNotes(readingId: string, notes: string | null, now: Date): Result<LibraryItem> {
    const nextNotes = notes === null ? undefined : notes;
    return this.replaceReading(readingId, (reading) => reading.cloneWith({ notes: nextNotes, updatedAt: now }), now);
  }

  rate(readingId: string, rating: number | null, visibility: Visibility, now: Date): Result<LibraryItem> {
    const nextRating = rating === null ? undefined : rating;
    return this.replaceReading(
      readingId,
      (reading) => reading.cloneWith({ rating: nextRating, ratingVisibility: visibility, updatedAt: now }),
      now,
    );
  }

  deleteReading(readingId: string, now: Date): Result<LibraryItem> {
    if (this.readingById(readingId) === undefined) {
      return Result.fail(LibraryErrors.READING_NOT_FOUND);
    }

    const readings = this.props.readings.filter((reading) => reading.id !== readingId);
    const pendingProgressEntries = this.pendingProgressEntries.filter((entry) => entry.readingId !== readingId);
    const shelf = readings.length === 0 && this.props.shelf === undefined ? Shelf.TO_READ : this.props.shelf;
    return this.cloneWith({ readings, pendingProgressEntries, shelf, updatedAt: now });
  }

  recordPastReading(
    input: { readingId: string; startedOn?: string; finishedOn?: string },
    now: Date,
  ): Result<LibraryItem> {
    const startedOn = resolveOptionalDate(input.startedOn, now);
    const finishedOn = resolveOptionalDate(input.finishedOn, now);
    const dates = Result.combine([startedOn, finishedOn]);
    if (dates.isFailure) {
      return dates.withFail;
    }

    const reading = createReadingWithRequiredId(input.readingId, {
      status: ReadingStatus.FINISHED,
      startedOn: startedOn.instance,
      finishedOn: finishedOn.instance,
      ratingVisibility: Visibility.PRIVATE,
      createdAt: now,
      updatedAt: now,
      statusChangedAt: now,
    });
    if (reading.isFailure) {
      return reading.withFail;
    }

    return this.cloneWith({ readings: [...this.props.readings, reading.instance], updatedAt: now });
  }

  applyUndo(undo: LibraryUndo, now: Date, localDate: string): Result<LibraryItem> {
    const payload = undo.value;

    switch (payload.kind) {
      case 'restore_shelf':
        return this.cloneWith({ shelf: payload.shelf ?? undefined, updatedAt: now });

      case 'remove_reading': {
        if (this.readingById(payload.readingId) === undefined) {
          return Result.fail(LibraryErrors.READING_NOT_FOUND);
        }
        const readings = this.props.readings.filter((reading) => reading.id !== payload.readingId);
        const pendingProgressEntries = this.pendingProgressEntries.filter(
          (entry) => entry.readingId !== payload.readingId,
        );
        return this.cloneWith({ readings, pendingProgressEntries, shelf: payload.shelf ?? undefined, updatedAt: now });
      }

      case 'restore_reading': {
        const target = this.readingById(payload.readingId);
        if (target === undefined) {
          return Result.fail(LibraryErrors.READING_NOT_FOUND);
        }
        if (!target.isOpen && isOpenStatus(payload.status) && this.hasOtherOpenReading(target.id)) {
          return Result.fail(LibraryErrors.READING_REOPEN_NOT_ALLOWED);
        }

        const finishedOn =
          payload.finishedOn === null
            ? Result.ok<string | undefined>(undefined)
            : validateReadingDate(payload.finishedOn, now);
        if (finishedOn.isFailure) {
          return finishedOn.withFail;
        }

        const nextReading = target.cloneWith({
          status: payload.status,
          progress: payload.progress ?? undefined,
          finishedOn: finishedOn.instance,
          updatedAt: now,
          statusChangedAt: target.status !== payload.status ? now : target.statusChangedAt,
        });
        if (nextReading.isFailure) {
          return nextReading.withFail;
        }

        let pendingProgressEntries = this.pendingProgressEntries;
        if (
          (target.isOpen || nextReading.instance.isOpen) &&
          !sameProgress(target.progress, nextReading.instance.progress)
        ) {
          const recordedProgress: ProgressValue = nextReading.instance.progress ?? {
            kind: target.progress!.kind,
            value: 0,
          };
          const entry = this.buildProgressEntry(
            target.id,
            recordedProgress,
            nextReading.instance.totalPages,
            ReadingProgressSource.UNDO,
            now,
            localDate,
          );
          if (entry.isFailure) {
            return entry.withFail;
          }
          pendingProgressEntries = [...pendingProgressEntries, entry.instance];
        }

        const readings = this.props.readings.map((reading) =>
          reading.id === payload.readingId ? nextReading.instance : reading,
        );
        return this.cloneWith({ readings, pendingProgressEntries, updatedAt: now });
      }
    }
  }

  private buildProgressEntry(
    readingId: string,
    progress: ProgressValue,
    totalPages: number | undefined,
    source: ReadingProgressSource,
    recordedAt: Date,
    localDate: string,
  ): Result<ReadingProgressEntry> {
    return ReadingProgressEntry.tryCreate({
      readingId,
      accountId: this.props.accountId,
      progress,
      totalPages,
      source,
      recordedAt,
      localDate,
    });
  }

  private hasOtherOpenReading(readingId: string): boolean {
    return this.props.readings.some((reading) => reading.id !== readingId && reading.isOpen);
  }

  private addExclusiveReading(reading: Result<Reading>, now: Date): Transition {
    if (reading.isFailure) {
      return reading.withFail;
    }

    const previousShelf = this.props.shelf ?? null;
    const updated = this.cloneWith({
      shelf: undefined,
      readings: [...this.props.readings, reading.instance],
      updatedAt: now,
    });
    if (updated.isFailure) {
      return updated.withFail;
    }

    return Result.ok({
      book: updated.instance,
      undo: { kind: 'remove_reading', readingId: reading.instance.id, shelf: previousShelf },
    });
  }

  private replaceReading(
    readingId: string,
    buildNext: (reading: Reading) => Result<Reading>,
    now: Date,
  ): Result<LibraryItem> {
    const target = this.readingById(readingId);
    if (target === undefined) {
      return Result.fail(LibraryErrors.READING_NOT_FOUND);
    }

    const nextReading = buildNext(target);
    if (nextReading.isFailure) {
      return nextReading.withFail;
    }

    const readings = this.props.readings.map((reading) => (reading.id === readingId ? nextReading.instance : reading));
    return this.cloneWith({ readings, updatedAt: now });
  }
}
