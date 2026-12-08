import { Id } from '@literaclubs/shared';
import { LibraryItemProps, Reading, ReadingProps, ReadingStatus, Visibility } from '../../index';

export const DEFAULT_ACCOUNT_ID = '11111111-1111-4111-8111-111111111111';
export const DEFAULT_WORK_ID = '22222222-2222-4222-8222-222222222222';
export const DEFAULT_EDITION_ID = '33333333-3333-4333-8333-333333333333';
export const DEFAULT_CLUB_ID = '44444444-4444-4444-8444-444444444444';
export const DEFAULT_CLUB_READING_ID = '55555555-5555-4555-8555-555555555555';

export function aReadingProps(overrides: Partial<ReadingProps> = {}): ReadingProps {
  const status = overrides.status ?? ReadingStatus.FINISHED;
  const defaultStartedOn = status === ReadingStatus.READING ? '2026-01-01' : undefined;

  return {
    id: Id.createUUID(),
    status,
    ratingVisibility: Visibility.PRIVATE,
    startedOn: defaultStartedOn,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    statusChangedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

export function aReading(overrides: Partial<ReadingProps> = {}): Reading {
  return Reading.create(aReadingProps(overrides));
}

export function aBook(overrides: Partial<LibraryItemProps> = {}): LibraryItemProps {
  return {
    id: Id.createUUID(),
    accountId: DEFAULT_ACCOUNT_ID,
    workId: DEFAULT_WORK_ID,
    shelf: undefined,
    readings: [aReading()],
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}
