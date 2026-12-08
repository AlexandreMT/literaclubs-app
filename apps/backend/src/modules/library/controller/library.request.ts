import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { AddBookChoice } from '@literaclubs/library';

const ADD_BOOK_CHOICES = [
  'to_read',
  'reading',
  'read',
  'wishlist',
] as const satisfies readonly AddBookChoice[];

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
