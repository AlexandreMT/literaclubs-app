import { Result, ValueObject, ValueObjectConfig } from '@literaclubs/shared';
import { LibraryErrors } from '../../library.errors';
import { ReadingDate } from './reading-date.vo';
import { ProgressValue, ReadingProgress } from './reading-progress.vo';
import { ReadingStatus } from './reading-status.enum';
import { parseEnum, requiredId } from './reading.entity';
import { Shelf } from './shelf.enum';

export type LibraryUndoValue =
  | {
      kind: 'restore_reading';
      readingId: string;
      status: ReadingStatus;
      progress: ProgressValue | null;
      finishedOn: string | null;
    }
  | { kind: 'remove_reading'; readingId: string; shelf: Shelf | null }
  | { kind: 'restore_shelf'; shelf: Shelf | null };

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function hasExactKeys(record: Record<string, unknown>, expected: readonly string[]): boolean {
  const keys = Object.keys(record);
  return keys.length === expected.length && expected.every((key) => Object.prototype.hasOwnProperty.call(record, key));
}

function parseReadingId(raw: unknown): Result<string> {
  if (typeof raw !== 'string') {
    return Result.fail(LibraryErrors.UNDO_INVALID);
  }
  const parsed = requiredId(raw);
  return parsed.isFailure ? Result.fail(LibraryErrors.UNDO_INVALID) : Result.ok(parsed.instance.value);
}

function parseNullableShelf(raw: unknown): Result<Shelf | null> {
  if (raw === null) {
    return Result.ok<Shelf | null>(null);
  }
  return parseEnum(Shelf, raw, LibraryErrors.UNDO_INVALID);
}

function parseNullableProgress(raw: unknown): Result<ProgressValue | null> {
  if (raw === null) {
    return Result.ok<ProgressValue | null>(null);
  }
  if (!isPlainRecord(raw) || !hasExactKeys(raw, ['kind', 'value'])) {
    return Result.fail(LibraryErrors.UNDO_INVALID);
  }
  const parsed = ReadingProgress.tryCreate(raw as unknown as ProgressValue);
  if (parsed.isFailure) {
    return Result.fail(LibraryErrors.UNDO_INVALID);
  }
  return Result.ok<ProgressValue | null>({ kind: parsed.instance.value.kind, value: parsed.instance.value.value });
}

function parseNullableFinishedOn(raw: unknown): Result<string | null> {
  if (raw === null) {
    return Result.ok<string | null>(null);
  }
  if (typeof raw !== 'string') {
    return Result.fail(LibraryErrors.UNDO_INVALID);
  }
  const parsed = ReadingDate.tryCreate(raw);
  return parsed.isFailure ? Result.fail(LibraryErrors.UNDO_INVALID) : Result.ok<string | null>(parsed.instance.value);
}

/** Serialized compensating action returned by reversible library transitions. */
export class LibraryUndo extends ValueObject<LibraryUndoValue, ValueObjectConfig> {
  private constructor(value: LibraryUndoValue) {
    super(value);
  }

  static create(value: LibraryUndoValue): LibraryUndo {
    const result = LibraryUndo.tryCreate(value);
    result.validator.throwsIfFailed();
    return result.instance;
  }

  static tryCreate(raw: unknown): Result<LibraryUndo> {
    if (!isPlainRecord(raw)) {
      return Result.fail(LibraryErrors.UNDO_INVALID);
    }

    switch (raw.kind) {
      case 'restore_reading': {
        if (!hasExactKeys(raw, ['kind', 'readingId', 'status', 'progress', 'finishedOn'])) {
          return Result.fail(LibraryErrors.UNDO_INVALID);
        }
        const readingId = parseReadingId(raw.readingId);
        const status = parseEnum(ReadingStatus, raw.status, LibraryErrors.UNDO_INVALID);
        const progress = parseNullableProgress(raw.progress);
        const finishedOn = parseNullableFinishedOn(raw.finishedOn);
        const combined = Result.combine([readingId, status, progress, finishedOn]);
        if (combined.isFailure) {
          return Result.fail(LibraryErrors.UNDO_INVALID);
        }
        return Result.ok(
          new LibraryUndo({
            kind: 'restore_reading',
            readingId: readingId.instance,
            status: status.instance,
            progress: progress.instance,
            finishedOn: finishedOn.instance,
          }),
        );
      }

      case 'remove_reading': {
        if (!hasExactKeys(raw, ['kind', 'readingId', 'shelf'])) {
          return Result.fail(LibraryErrors.UNDO_INVALID);
        }
        const readingId = parseReadingId(raw.readingId);
        const shelf = parseNullableShelf(raw.shelf);
        const combined = Result.combine([readingId, shelf]);
        if (combined.isFailure) {
          return Result.fail(LibraryErrors.UNDO_INVALID);
        }
        return Result.ok(
          new LibraryUndo({
            kind: 'remove_reading',
            readingId: readingId.instance,
            shelf: shelf.instance,
          }),
        );
      }

      case 'restore_shelf': {
        if (!hasExactKeys(raw, ['kind', 'shelf'])) {
          return Result.fail(LibraryErrors.UNDO_INVALID);
        }
        const shelf = parseNullableShelf(raw.shelf);
        if (shelf.isFailure) {
          return Result.fail(LibraryErrors.UNDO_INVALID);
        }
        return Result.ok(
          new LibraryUndo({
            kind: 'restore_shelf',
            shelf: shelf.instance,
          }),
        );
      }

      default:
        return Result.fail(LibraryErrors.UNDO_INVALID);
    }
  }
}
