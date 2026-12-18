import { ApiProperty } from '@nestjs/swagger';
import {
  CLUB_READING_MATERIAL_DESCRIPTION_MAX_LENGTH,
  CLUB_READING_MATERIAL_TITLE_MAX_LENGTH,
  ClubReadingMaterialKind,
  ClubReadingVideoRole,
} from '@literaclubs/club';

/** A stage as a person types it; the discussion is a day and a time in the club's zone. */
export class ClubReadingStageFieldsBody {
  @ApiProperty({ example: 1 })
  pageFrom!: number;

  @ApiProperty({ example: 120 })
  pageTo!: number;

  @ApiProperty({ example: 1, required: false, nullable: true })
  chapterFrom?: number | null;

  @ApiProperty({ example: 9, required: false, nullable: true })
  chapterTo?: number | null;

  @ApiProperty({
    example: '2026-12-27',
    format: 'date',
    description: 'Discussion day in the club time zone',
  })
  discussionDate!: string;

  @ApiProperty({
    example: '20:00',
    description: 'Discussion time (24 h, HH:mm) in the club time zone',
  })
  discussionTime!: string;
}

export class StartClubReadingBody {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000041',
    format: 'uuid',
  })
  workId!: string;

  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000042',
    format: 'uuid',
    required: false,
    nullable: true,
    description: 'The edition read; the work default edition when absent',
  })
  editionId?: string | null;

  @ApiProperty({
    example: '2026-12-20',
    format: 'date',
    description: 'First day of the reading in the club time zone',
  })
  startsOn!: string;

  @ApiProperty({ type: ClubReadingStageFieldsBody })
  firstStage!: ClubReadingStageFieldsBody;
}

export class ChangeClubReadingBookBody {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000041',
    format: 'uuid',
  })
  workId!: string;

  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000042',
    format: 'uuid',
    required: false,
    nullable: true,
    description: 'The edition read; the work default edition when absent',
  })
  editionId?: string | null;

  @ApiProperty({
    example: '2026-12-16T14:03:21.512Z',
    format: 'date-time',
    description:
      'The reading updatedAt from the view the form was loaded with; a reading saved since then (or a missing or ' +
      'malformed value) answers 409 CLUB_READING_CONFLICT',
  })
  expectedUpdatedAt!: string;
}

export class SaveClubReadingStageBody {
  @ApiProperty({ type: ClubReadingStageFieldsBody })
  stage!: ClubReadingStageFieldsBody;

  @ApiProperty({
    example: '2026-12-20',
    format: 'date',
    required: false,
    description: 'Only when editing stage 1: moves the start of the reading',
  })
  startsOn?: string;

  @ApiProperty({
    example: '2026-12-16T14:03:21.512Z',
    format: 'date-time',
    description:
      'The reading updatedAt from the view the form was loaded with; a reading saved since then (or a missing or ' +
      'malformed value) answers 409 CLUB_READING_CONFLICT',
  })
  expectedUpdatedAt!: string;
}

/** The multipart body of a material: a file or a link, for a stage or (empty `stageId`) the whole reading. */
export class AddClubReadingMaterialBody {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    required: false,
    description: 'PDF, JPEG or PNG; exclusive with url',
  })
  file?: unknown;

  @ApiProperty({
    example: 'Guia de leitura',
    maxLength: CLUB_READING_MATERIAL_TITLE_MAX_LENGTH,
  })
  title!: string;

  @ApiProperty({
    example: 'Perguntas para a discussão',
    maxLength: CLUB_READING_MATERIAL_DESCRIPTION_MAX_LENGTH,
    required: false,
  })
  description?: string;

  @ApiProperty({
    example: 'https://example.com/guia',
    required: false,
    description: 'A link material; exclusive with file',
  })
  url?: string;

  @ApiProperty({
    enum: ClubReadingMaterialKind,
    enumName: 'ClubReadingMaterialKind',
    example: ClubReadingMaterialKind.Video,
    required: false,
    description:
      'Explicit kind; omitted infers file when file is present and link when url is present',
  })
  kind?: ClubReadingMaterialKind;

  @ApiProperty({
    enum: ClubReadingVideoRole,
    enumName: 'ClubReadingVideoRole',
    example: ClubReadingVideoRole.Live,
    required: false,
    description: 'Required when kind is video',
  })
  videoRole?: ClubReadingVideoRole;

  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000051',
    format: 'uuid',
    required: false,
    description: 'The stage; absent or empty for the whole reading',
  })
  stageId?: string;
}
