import {
  ApiExtraModels,
  ApiProperty,
  ApiPropertyOptional,
  getSchemaPath,
} from '@nestjs/swagger';
import {
  type AddBookChoice,
  DisplayedShelf,
  NOTES_MAX_LENGTH,
  type ProgressValue,
  QUOTE_TEXT_MAX_LENGTH,
  RATING_MAX,
  RATING_MIN,
  ReadingStatus,
  Shelf,
  TOTAL_PAGES_MAX,
  Visibility,
} from '@literaclubs/library';
import {
  PROGRESS_KINDS,
  ProgressValueResponse,
  RemoveReadingUndoResponse,
  RestoreReadingUndoResponse,
  RestoreShelfUndoResponse,
} from './library.response';

const ADD_BOOK_CHOICES = [
  'to_read',
  'reading',
  'read',
  'wishlist',
] as const satisfies readonly AddBookChoice[];

export type CreateReadingKind = 'start' | 'read' | 'past';

const CREATE_READING_KINDS = [
  'start',
  'read',
  'past',
] as const satisfies readonly CreateReadingKind[];

export class AddBookBody {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000001',
    format: 'uuid',
  })
  workId!: string;

  @ApiPropertyOptional({
    example: '5a1b7c10-0000-4000-8000-000000000011',
    format: 'uuid',
  })
  editionId?: string;

  @ApiProperty({
    enum: ADD_BOOK_CHOICES,
    enumName: 'AddBookChoice',
    example: 'to_read',
  })
  choice!: AddBookChoice;

  @ApiPropertyOptional({
    example: '2026-11-15',
    description: 'YYYY-MM-DD or YYYY-MM; required when choice is reading',
  })
  startedOn?: string;

  @ApiPropertyOptional({
    example: '2026-11-28',
    description: 'YYYY-MM-DD or YYYY-MM; optional when choice is read',
  })
  finishedOn?: string;

  @ApiPropertyOptional({
    example: false,
    description:
      'When true with choice read, records an earlier undated finished reading as well',
  })
  readMoreThanOnce?: boolean;
}

export class MoveBookToShelfBody {
  @ApiProperty({
    enum: Shelf,
    enumName: 'Shelf',
    example: Shelf.WISHLIST,
  })
  shelf!: Shelf;
}

export class CreateReadingBody {
  @ApiProperty({
    enum: CREATE_READING_KINDS,
    enumName: 'CreateReadingKind',
    example: 'start',
  })
  kind!: CreateReadingKind;

  @ApiPropertyOptional({
    example: '2026-12-07',
    description:
      'YYYY-MM-DD or YYYY-MM; required when kind is start, optional when kind is past',
  })
  startedOn?: string;

  @ApiPropertyOptional({
    example: '2026-12-07',
    description:
      'YYYY-MM-DD or YYYY-MM; optional when kind is read or past (required when startedOn is set)',
  })
  finishedOn?: string;

  @ApiPropertyOptional({
    example: '5a1b7c10-0000-4000-8000-000000000011',
    format: 'uuid',
  })
  editionId?: string;
}

export class ChangeReadingStatusBody {
  @ApiProperty({
    enum: ReadingStatus,
    enumName: 'ReadingStatus',
    example: ReadingStatus.PAUSED,
  })
  status!: ReadingStatus;

  @ApiPropertyOptional({
    example: '2026-12-07',
    description:
      'YYYY-MM-DD or YYYY-MM; required when finishing a reading with a start date',
  })
  finishedOn?: string;
}

export class ListLibraryBooksQueryParams {
  @ApiPropertyOptional({
    enum: DisplayedShelf,
    enumName: 'DisplayedShelf',
    example: DisplayedShelf.READING,
    description: 'Filter by displayed shelf (ignored when year is set)',
  })
  shelf?: DisplayedShelf;

  @ApiPropertyOptional({
    type: Number,
    example: 2026,
    description: 'Filter finished readings by completion year (YYYY)',
  })
  year?: string | number;

  @ApiPropertyOptional({
    type: Number,
    example: 1,
    description: '1-based page number (defaults to 1)',
  })
  page?: string | number;
}

export class BookPageQueryParams {
  @ApiPropertyOptional({
    type: Number,
    example: 1,
    description:
      '1-based reading number to select (defaults to open reading or latest)',
  })
  reading?: string | number;
}

export class UpdateReadingProgressBody implements ProgressValue {
  @ApiProperty({
    enum: PROGRESS_KINDS,
    enumName: 'ProgressKind',
    example: 'page',
  })
  kind!: ProgressValue['kind'];

  @ApiProperty({ example: 112 })
  value!: number;
}

export class UpdateReadingBody {
  @ApiPropertyOptional({
    example: '5a1b7c10-0000-4000-8000-000000000011',
    format: 'uuid',
    nullable: true,
  })
  editionId?: string | null;

  @ApiPropertyOptional({
    example: 320,
    maximum: TOTAL_PAGES_MAX,
    nullable: true,
  })
  totalPages?: number | null;

  @ApiPropertyOptional({
    example: '2026-11-15',
    description: 'YYYY-MM-DD or YYYY-MM',
    nullable: true,
  })
  startedOn?: string | null;

  @ApiPropertyOptional({
    example: '2026-11-28',
    description: 'YYYY-MM-DD or YYYY-MM',
    nullable: true,
  })
  finishedOn?: string | null;

  @ApiPropertyOptional({
    type: ProgressValueResponse,
    nullable: true,
  })
  progress?: ProgressValueResponse | null;
}

export class UpdateReadingNotesBody {
  @ApiProperty({
    example: 'Favorite passage about Capitu in chapter 32.',
    maxLength: NOTES_MAX_LENGTH,
    nullable: true,
  })
  notes!: string | null;
}

export class RateReadingBody {
  @ApiProperty({
    example: 5,
    minimum: RATING_MIN,
    maximum: RATING_MAX,
    nullable: true,
  })
  rating!: number | null;

  @ApiProperty({
    enum: Visibility,
    enumName: 'Visibility',
    example: Visibility.PRIVATE,
  })
  visibility!: Visibility;
}

export class SaveQuoteBody {
  @ApiPropertyOptional({
    example: '6b2c8d20-0000-4000-8000-000000000101',
    format: 'uuid',
  })
  readingId?: string;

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
}

export class UpdateQuoteBody {
  @ApiPropertyOptional({
    example: 'Capitu tinha olhos de ressaca.',
    maxLength: QUOTE_TEXT_MAX_LENGTH,
  })
  text?: string;

  @ApiPropertyOptional({ example: 64, maximum: TOTAL_PAGES_MAX })
  page?: number;

  @ApiPropertyOptional({
    enum: Visibility,
    enumName: 'Visibility',
    example: Visibility.PUBLIC,
  })
  visibility?: Visibility;
}

@ApiExtraModels(
  RestoreReadingUndoResponse,
  RemoveReadingUndoResponse,
  RestoreShelfUndoResponse,
)
export class UndoLibraryChangeBody {
  @ApiProperty({
    oneOf: [
      { $ref: getSchemaPath(RestoreReadingUndoResponse) },
      { $ref: getSchemaPath(RemoveReadingUndoResponse) },
      { $ref: getSchemaPath(RestoreShelfUndoResponse) },
    ],
    example: { kind: 'restore_shelf', shelf: Shelf.TO_READ },
  })
  undo!: unknown;
}
