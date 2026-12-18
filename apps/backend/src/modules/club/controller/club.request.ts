import { ApiProperty } from '@nestjs/swagger';
import {
  AgeRange,
  CLUB_AUDIENCE_MAX_LENGTH,
  CLUB_CITY_MAX_LENGTH,
  CLUB_DESCRIPTION_MAX_LENGTH,
  CLUB_GENRES_MAX,
  CLUB_MEMBER_LIMIT_MAX,
  CLUB_MEMBER_LIMIT_MIN,
  CLUB_NAME_MAX_LENGTH,
  CLUB_RULES_MAX_LENGTH,
  CLUB_SLUG_MAX_LENGTH,
  CLUB_SLUG_MIN_LENGTH,
  ClubFormat,
  ClubType,
  ClubVisibility,
  JoinPolicy,
  MeetingCadence,
} from '@literaclubs/club';

export class StartClubDraftBody {
  @ApiProperty({
    example: 'Leitores de Domingo',
    maxLength: CLUB_NAME_MAX_LENGTH,
  })
  name!: string;
}

/**
 * The fields of one wizard step; only the fields of the step in the path are read, the others are ignored.
 * A missing field is left alone, `null` or a blank text clears it.
 */
export class SaveClubDraftStepBody {
  @ApiProperty({
    example: true,
    required: false,
    description:
      'Moves the furthest step reached past this one (default true); false only saves',
  })
  advance?: boolean;

  @ApiProperty({
    example: 'leitores-de-domingo-sp',
    required: false,
    minLength: CLUB_SLUG_MIN_LENGTH,
    maxLength: CLUB_SLUG_MAX_LENGTH,
    description:
      'identity step: an address the person chose or a suggestion they accepted',
  })
  slug?: string;

  @ApiProperty({
    example: 'Leitores de Domingo',
    required: false,
    maxLength: CLUB_NAME_MAX_LENGTH,
    description: 'identity step',
  })
  name?: string;

  @ApiProperty({
    example: 'Um clube para ler romances brasileiros aos domingos.',
    required: false,
    nullable: true,
    maxLength: CLUB_DESCRIPTION_MAX_LENGTH,
    description: 'identity step',
  })
  description?: string | null;

  @ApiProperty({
    example: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    required: false,
    nullable: true,
    description:
      'identity step: optional YouTube, Vimeo, or Panda Video URL; null or blank clears it',
  })
  introVideoUrl?: string | null;

  @ApiProperty({
    enum: ClubType,
    enumName: 'ClubType',
    example: ClubType.GENERAL,
    required: false,
    nullable: true,
    description: 'audience step',
  })
  clubType?: string | null;

  @ApiProperty({
    type: [String],
    format: 'uuid',
    example: ['5a1b7c10-0000-4000-8000-000000000021'],
    required: false,
    maxItems: CLUB_GENRES_MAX,
    description: 'audience step: genre ids in the order chosen',
  })
  genreIds?: string[];

  @ApiProperty({
    example: 'pt',
    required: false,
    nullable: true,
    description: 'audience step: ISO 639-1 language code',
  })
  primaryLanguage?: string | null;

  @ApiProperty({
    example: 'BR',
    required: false,
    nullable: true,
    description: 'audience step: ISO 3166-1 alpha-2 country code',
  })
  countryCode?: string | null;

  @ApiProperty({
    example: 'São Paulo',
    required: false,
    nullable: true,
    maxLength: CLUB_CITY_MAX_LENGTH,
    description: 'audience step',
  })
  city?: string | null;

  @ApiProperty({
    example: 'Quem gosta de romances e quer conversar sobre eles',
    required: false,
    nullable: true,
    maxLength: CLUB_AUDIENCE_MAX_LENGTH,
    description: 'audience step',
  })
  audience?: string | null;

  @ApiProperty({
    enum: AgeRange,
    enumName: 'AgeRange',
    example: AgeRange.ALL,
    required: false,
    description: 'audience step',
  })
  ageRange?: string;

  @ApiProperty({
    enum: ClubFormat,
    enumName: 'ClubFormat',
    example: ClubFormat.ONLINE,
    required: false,
    nullable: true,
    description: 'meetings step',
  })
  format?: string | null;

  @ApiProperty({
    enum: MeetingCadence,
    enumName: 'MeetingCadence',
    example: MeetingCadence.MONTHLY,
    required: false,
    nullable: true,
    description: 'meetings step',
  })
  meetingCadence?: string | null;

  @ApiProperty({
    example: 'America/Sao_Paulo',
    required: false,
    nullable: true,
    description: 'meetings step: IANA time zone',
  })
  timeZone?: string | null;

  @ApiProperty({
    enum: ClubVisibility,
    enumName: 'ClubVisibility',
    example: ClubVisibility.PUBLIC,
    required: false,
    nullable: true,
    description: 'access step',
  })
  visibility?: string | null;

  @ApiProperty({
    enum: JoinPolicy,
    enumName: 'JoinPolicy',
    example: JoinPolicy.OPEN,
    required: false,
    nullable: true,
    description: 'access step',
  })
  joinPolicy?: string | null;

  @ApiProperty({
    example: 30,
    required: false,
    nullable: true,
    minimum: CLUB_MEMBER_LIMIT_MIN,
    maximum: CLUB_MEMBER_LIMIT_MAX,
    description: 'access step',
  })
  memberLimit?: number | null;

  @ApiProperty({
    example: 'Respeite as opiniões e evite spoilers fora da reunião.',
    required: false,
    nullable: true,
    maxLength: CLUB_RULES_MAX_LENGTH,
    description: 'access step',
  })
  rules?: string | null;
}

/** The multipart body of the cover upload. */
export class ClubCoverUploadBody {
  @ApiProperty({
    type: 'string',
    format: 'binary',
    description: 'JPG or PNG, landscape (wider than tall)',
  })
  file!: unknown;
}
