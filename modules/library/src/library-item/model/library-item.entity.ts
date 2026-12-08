import { Entity, EntityProps, Id, Result } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import { DisplayedShelf } from './displayed-shelf.enum';
import { ReadingDate } from './reading-date.vo';
import { ReadingPeriod } from './reading-period.service';
import { ReadingStatus } from './reading-status.enum';
import { Reading, ReadingProps, optionalId, parseEnum, requiredId } from './reading.entity';
import { Shelf } from './shelf.enum';

export interface LibraryItemProps extends EntityProps {
  accountId: string;
  workId: string;
  shelf?: Shelf;
  preferredEditionId?: string;
  readings: Reading[];
}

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

    const fields = Result.combine([id, accountId, workId, shelf, preferredEditionId, readings]);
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
}
