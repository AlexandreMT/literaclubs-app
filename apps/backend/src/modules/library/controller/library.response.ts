import {
  ApiExtraModels,
  ApiProperty,
  ApiPropertyOptional,
  getSchemaPath,
} from '@nestjs/swagger';
import {
  type BookPageDTO,
  type BookPageQuoteDTO,
  type BookPageReadingDTO,
  DisplayedShelf,
  LIBRARY_BOOKS_PAGE_SIZE,
  type LibraryBookCardDTO,
  type LibraryBookCardReadingDTO,
  type LibraryBooksDTO,
  type LibraryChangeDTO,
  type LibraryShelvesDTO,
  type LibraryUndoValue,
  NOTES_MAX_LENGTH,
  type OwnedWorkDTO,
  type ProgressValue,
  QUOTE_TEXT_MAX_LENGTH,
  RATING_MAX,
  RATING_MIN,
  ReadingStatus,
  Shelf,
  type ShelfStatusDTO,
  TOTAL_PAGES_MAX,
  Visibility,
} from '@literaclubs/library';
import type { WorkSummaryDTO } from '@literaclubs/catalog';

export const PROGRESS_KINDS = [
  'page',
  'percent',
] as const satisfies readonly ProgressValue['kind'][];

export class ProgressValueResponse implements ProgressValue {
  @ApiProperty({
    enum: PROGRESS_KINDS,
    enumName: 'ProgressKind',
    example: 'page',
  })
  kind!: 'page' | 'percent';

  @ApiProperty({ example: 112 })
  value!: number;
}

export class RestoreReadingUndoResponse {
  @ApiProperty({ enum: ['restore_reading'], example: 'restore_reading' })
  kind!: 'restore_reading';

  @ApiProperty({
    example: '6b2c8d20-0000-4000-8000-000000000101',
    format: 'uuid',
  })
  readingId!: string;

  @ApiProperty({
    enum: ReadingStatus,
    enumName: 'ReadingStatus',
    example: ReadingStatus.READING,
  })
  status!: ReadingStatus;

  @ApiProperty({ type: ProgressValueResponse, nullable: true })
  progress!: ProgressValueResponse | null;

  @ApiProperty({
    example: '2026-11-28',
    nullable: true,
    description: 'YYYY-MM-DD or YYYY-MM',
  })
  finishedOn!: string | null;
}

export class RemoveReadingUndoResponse {
  @ApiProperty({ enum: ['remove_reading'], example: 'remove_reading' })
  kind!: 'remove_reading';

  @ApiProperty({
    example: '6b2c8d20-0000-4000-8000-000000000101',
    format: 'uuid',
  })
  readingId!: string;

  @ApiProperty({
    enum: Shelf,
    enumName: 'Shelf',
    nullable: true,
    example: Shelf.TO_READ,
  })
  shelf!: Shelf | null;
}

export class RestoreShelfUndoResponse {
  @ApiProperty({ enum: ['restore_shelf'], example: 'restore_shelf' })
  kind!: 'restore_shelf';

  @ApiProperty({
    enum: Shelf,
    enumName: 'Shelf',
    nullable: true,
    example: Shelf.TO_READ,
  })
  shelf!: Shelf | null;
}

@ApiExtraModels(
  RestoreReadingUndoResponse,
  RemoveReadingUndoResponse,
  RestoreShelfUndoResponse,
)
export class LibraryChangeResponse implements LibraryChangeDTO {
  @ApiProperty({
    example: '6b2c8d20-0000-4000-8000-000000000001',
    format: 'uuid',
  })
  bookId!: string;

  @ApiProperty({
    enum: DisplayedShelf,
    enumName: 'DisplayedShelf',
    example: DisplayedShelf.TO_READ,
  })
  displayedShelf!: DisplayedShelf;

  @ApiProperty({
    nullable: true,
    oneOf: [
      { $ref: getSchemaPath(RestoreReadingUndoResponse) },
      { $ref: getSchemaPath(RemoveReadingUndoResponse) },
      { $ref: getSchemaPath(RestoreShelfUndoResponse) },
    ],
    example: null,
  })
  undo!: LibraryUndoValue | null;
}

export class LibraryBookCardReadingResponse implements LibraryBookCardReadingDTO {
  @ApiProperty({
    example: '6b2c8d20-0000-4000-8000-000000000101',
    format: 'uuid',
  })
  readingId!: string;

  @ApiProperty({ example: 1 })
  number!: number;

  @ApiPropertyOptional({ type: ProgressValueResponse })
  progress?: ProgressValueResponse;

  @ApiPropertyOptional({ example: 256 })
  totalPages?: number;

  @ApiPropertyOptional({
    example: '2026-11-15',
    description: 'YYYY-MM-DD or YYYY-MM',
  })
  startedOn?: string;

  @ApiProperty({
    example: '2026-11-15T12:00:00.000Z',
    format: 'date-time',
  })
  statusChangedAt!: string;
}

export class LibraryBookCardResponse implements LibraryBookCardDTO {
  @ApiProperty({
    example: '6b2c8d20-0000-4000-8000-000000000001',
    format: 'uuid',
  })
  bookId!: string;

  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000001',
    format: 'uuid',
  })
  workId!: string;

  @ApiProperty({ example: 'Dom Casmurro' })
  title!: string;

  @ApiProperty({ type: [String], example: ['Machado de Assis'] })
  authors!: string[];

  @ApiPropertyOptional({ example: 'https://covers.example/dom-casmurro.jpg' })
  coverUrl?: string;

  @ApiProperty({
    enum: DisplayedShelf,
    enumName: 'DisplayedShelf',
    example: DisplayedShelf.READING,
  })
  displayedShelf!: DisplayedShelf;

  @ApiPropertyOptional({
    example: '6b2c8d20-0000-4000-8000-000000000101',
    format: 'uuid',
    description:
      'Active reading id when displayedShelf is reading or paused (useful in year view where reading holds the year finished reading)',
  })
  openReadingId?: string;

  @ApiPropertyOptional({ type: LibraryBookCardReadingResponse })
  reading?: LibraryBookCardReadingResponse;

  @ApiPropertyOptional({
    example: '2026-09-12',
    description: 'YYYY-MM-DD or YYYY-MM',
  })
  finishedOn?: string;
}

export class ShelfCountsResponse implements Record<DisplayedShelf, number> {
  @ApiProperty({ example: 1 })
  [DisplayedShelf.READING]!: number;

  @ApiProperty({ example: 0 })
  [DisplayedShelf.PAUSED]!: number;

  @ApiProperty({ example: 1 })
  [DisplayedShelf.TO_READ]!: number;

  @ApiProperty({ example: 0 })
  [DisplayedShelf.WISHLIST]!: number;

  @ApiProperty({ example: 1 })
  [DisplayedShelf.FINISHED]!: number;

  @ApiProperty({ example: 0 })
  [DisplayedShelf.ABANDONED]!: number;
}

export class LibraryShelvesResponse implements LibraryShelvesDTO {
  @ApiProperty({ type: [LibraryBookCardResponse] })
  reading!: LibraryBookCardResponse[];

  @ApiProperty({ type: [LibraryBookCardResponse] })
  toReadSample!: LibraryBookCardResponse[];

  @ApiProperty({ type: [LibraryBookCardResponse] })
  recentFinished!: LibraryBookCardResponse[];

  @ApiProperty({ type: ShelfCountsResponse })
  counts!: ShelfCountsResponse;

  @ApiProperty({ example: 1 })
  finishedThisYear!: number;

  @ApiProperty({ example: 2026 })
  year!: number;
}

export class LibraryBooksResponse implements LibraryBooksDTO {
  @ApiProperty({ type: [LibraryBookCardResponse] })
  items!: LibraryBookCardResponse[];

  @ApiProperty({ example: 1 })
  page!: number;

  @ApiProperty({ example: LIBRARY_BOOKS_PAGE_SIZE })
  pageSize!: number;

  @ApiProperty({ example: 3 })
  total!: number;

  @ApiProperty({ type: ShelfCountsResponse })
  counts!: ShelfCountsResponse;

  @ApiProperty({ type: [Number], example: [2026, 2025] })
  years!: number[];

  @ApiPropertyOptional({
    example: 3,
    description:
      'Total finished readings in the requested year; only present when filtering by year',
  })
  finishedInYear?: number;
}

export class ShelfStatusReadingResponse {
  @ApiProperty({
    enum: ReadingStatus,
    enumName: 'ReadingStatus',
    example: ReadingStatus.READING,
  })
  status!: ReadingStatus;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 34,
    description: 'Reading progress in percent; null when unknown',
  })
  progressPercent!: number | null;

  @ApiProperty({ example: '2026-12-01T10:00:00.000Z' })
  updatedAt!: string;
}

export class ShelfStatusResponse implements ShelfStatusDTO {
  @ApiProperty({
    example: '6b2c8d20-0000-4000-8000-000000000001',
    format: 'uuid',
  })
  bookId!: string;

  @ApiProperty({
    enum: DisplayedShelf,
    enumName: 'DisplayedShelf',
    example: DisplayedShelf.READING,
  })
  displayedShelf!: DisplayedShelf;

  @ApiProperty({
    type: ShelfStatusReadingResponse,
    nullable: true,
    description: 'Most recently updated reading of the work; null without one',
  })
  reading!: ShelfStatusReadingResponse | null;
}

export class OwnedWorkResponse implements OwnedWorkDTO {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000001',
    format: 'uuid',
  })
  workId!: string;

  @ApiProperty({
    example: '6b2c8d20-0000-4000-8000-000000000001',
    format: 'uuid',
  })
  bookId!: string;

  @ApiProperty({
    enum: DisplayedShelf,
    enumName: 'DisplayedShelf',
    example: DisplayedShelf.READING,
  })
  displayedShelf!: DisplayedShelf;

  @ApiProperty({ example: false })
  hasFinishedReading!: boolean;
}

export class WorkSummaryDefaultEditionResponse {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000011',
    format: 'uuid',
  })
  editionId!: string;

  @ApiPropertyOptional({ example: 'https://covers.example/dom-casmurro.jpg' })
  coverUrl?: string;

  @ApiPropertyOptional({ example: 256 })
  pageCount?: number;

  @ApiPropertyOptional({ example: 2019 })
  publishedYear?: number;
}

export class WorkSummaryResponse implements WorkSummaryDTO {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000001',
    format: 'uuid',
  })
  workId!: string;

  @ApiProperty({ example: 'Dom Casmurro' })
  title!: string;

  @ApiProperty({ type: [String], example: ['Machado de Assis'] })
  authors!: string[];

  @ApiProperty({ example: false })
  unreviewed!: boolean;

  @ApiProperty({ type: WorkSummaryDefaultEditionResponse, nullable: true })
  defaultEdition!: WorkSummaryDefaultEditionResponse | null;
}

export class BookPageReadingResponse implements BookPageReadingDTO {
  @ApiProperty({
    example: '6b2c8d20-0000-4000-8000-000000000101',
    format: 'uuid',
  })
  readingId!: string;

  @ApiProperty({ example: 1 })
  number!: number;

  @ApiProperty({
    enum: ReadingStatus,
    enumName: 'ReadingStatus',
    example: ReadingStatus.READING,
  })
  status!: ReadingStatus;

  @ApiPropertyOptional({
    example: '5a1b7c10-0000-4000-8000-000000000011',
    format: 'uuid',
  })
  editionId?: string;

  @ApiPropertyOptional({ example: 256, maximum: TOTAL_PAGES_MAX })
  totalPages?: number;

  @ApiPropertyOptional({
    example: '2026-11-15',
    description: 'YYYY-MM-DD or YYYY-MM',
  })
  startedOn?: string;

  @ApiPropertyOptional({
    example: '2026-11-28',
    description: 'YYYY-MM-DD or YYYY-MM',
  })
  finishedOn?: string;

  @ApiPropertyOptional({ type: ProgressValueResponse })
  progress?: ProgressValueResponse;

  @ApiPropertyOptional({
    example: 5,
    minimum: RATING_MIN,
    maximum: RATING_MAX,
  })
  rating?: number;

  @ApiProperty({
    enum: Visibility,
    enumName: 'Visibility',
    example: Visibility.PRIVATE,
  })
  ratingVisibility!: Visibility;

  @ApiPropertyOptional({
    example: '7c3d9e30-0000-4000-8000-000000000201',
    format: 'uuid',
  })
  clubId?: string;

  @ApiPropertyOptional({
    example: '7c3d9e30-0000-4000-8000-000000000202',
    format: 'uuid',
  })
  clubReadingId?: string;

  @ApiProperty({ example: false })
  isUndated!: boolean;
}

export class BookPageSelectedReadingResponse extends BookPageReadingResponse {
  @ApiPropertyOptional({
    example: 'Favorite passage about Capitu in chapter 32.',
    maxLength: NOTES_MAX_LENGTH,
  })
  notes?: string;
}

export class BookPageQuoteResponse implements BookPageQuoteDTO {
  @ApiProperty({
    example: '8d4eaf40-0000-4000-8000-000000000301',
    format: 'uuid',
  })
  quoteId!: string;

  @ApiPropertyOptional({
    example: '6b2c8d20-0000-4000-8000-000000000101',
    format: 'uuid',
  })
  readingId?: string;

  @ApiPropertyOptional({ example: 1 })
  readingNumber?: number;

  @ApiProperty({
    example: 'Capitu tinha olhos de ressaca.',
    maxLength: QUOTE_TEXT_MAX_LENGTH,
  })
  text!: string;

  @ApiProperty({ example: 64, maximum: TOTAL_PAGES_MAX })
  page!: number;

  @ApiProperty({
    enum: Visibility,
    enumName: 'Visibility',
    example: Visibility.PRIVATE,
  })
  visibility!: Visibility;

  @ApiProperty({
    example: '2026-11-20T14:30:00.000Z',
    format: 'date-time',
  })
  createdAt!: string;
}

export class BookPageResponse implements BookPageDTO {
  @ApiProperty({
    example: '6b2c8d20-0000-4000-8000-000000000001',
    format: 'uuid',
  })
  bookId!: string;

  @ApiProperty({ type: WorkSummaryResponse })
  work!: WorkSummaryResponse;

  @ApiProperty({
    enum: DisplayedShelf,
    enumName: 'DisplayedShelf',
    example: DisplayedShelf.READING,
  })
  displayedShelf!: DisplayedShelf;

  @ApiPropertyOptional({
    example: '5a1b7c10-0000-4000-8000-000000000011',
    format: 'uuid',
  })
  preferredEditionId?: string;

  @ApiProperty({ example: 0 })
  rereadCount!: number;

  @ApiProperty({ type: [BookPageReadingResponse] })
  readings!: BookPageReadingResponse[];

  @ApiProperty({ type: BookPageSelectedReadingResponse, nullable: true })
  selected!: BookPageSelectedReadingResponse | null;

  @ApiProperty({ type: [BookPageQuoteResponse] })
  quotes!: BookPageQuoteResponse[];
}

export class SavedQuoteResponse {
  @ApiProperty({
    example: '8d4eaf40-0000-4000-8000-000000000301',
    format: 'uuid',
  })
  quoteId!: string;
}
