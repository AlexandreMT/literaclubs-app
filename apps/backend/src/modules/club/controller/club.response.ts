import { ApiProperty } from '@nestjs/swagger';
import {
  AccessModel,
  AgeRange,
  ClubFormat,
  ClubStatus,
  ClubStep,
  ClubType,
  ClubVisibility,
  JoinPolicy,
  MeetingCadence,
} from '@literaclubs/club';
import { VideoProvider } from '@literaclubs/shared';

export class EmbeddedVideoResponse {
  @ApiProperty({ example: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })
  url!: string;

  @ApiProperty({
    enum: VideoProvider,
    enumName: 'VideoProvider',
    example: VideoProvider.YOUTUBE,
  })
  provider!: VideoProvider;

  @ApiProperty({ example: 'dQw4w9WgXcQ' })
  videoId!: string;

  @ApiProperty({
    example: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0',
  })
  embedUrl!: string;

  @ApiProperty({
    example: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    nullable: true,
  })
  watchUrl!: string | null;

  @ApiProperty({
    example: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    nullable: true,
  })
  thumbnailUrl!: string | null;
}

export class ClubGenreResponse {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000021',
    format: 'uuid',
  })
  id!: string;

  @ApiProperty({ example: 'Romance' })
  name!: string;
}

/** A club as the screens show it: genres named, the cover as a URL, never the creator id. */
export class ClubViewResponse {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000001',
    format: 'uuid',
  })
  id!: string;

  @ApiProperty({ example: 'leitores-de-domingo', nullable: true })
  slug!: string | null;

  @ApiProperty({ example: false })
  slugCustomized!: boolean;

  @ApiProperty({ example: 'Leitores de Domingo' })
  name!: string;

  @ApiProperty({
    example: 'Um clube para ler romances brasileiros aos domingos.',
    nullable: true,
  })
  description!: string | null;

  @ApiProperty({
    example:
      'http://localhost:9000/literaclubs-media/club-covers/5a1b7c10-0000-4000-8000-000000000031.webp',
    nullable: true,
  })
  coverUrl!: string | null;

  @ApiProperty({
    example: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    nullable: true,
  })
  introVideoUrl!: string | null;

  @ApiProperty({ type: EmbeddedVideoResponse, nullable: true })
  introVideo!: EmbeddedVideoResponse | null;

  @ApiProperty({
    enum: ClubType,
    enumName: 'ClubType',
    example: ClubType.GENERAL,
    nullable: true,
  })
  clubType!: string | null;

  @ApiProperty({ type: [ClubGenreResponse] })
  genres!: ClubGenreResponse[];

  @ApiProperty({ example: 'pt', nullable: true })
  primaryLanguage!: string | null;

  @ApiProperty({ example: 'BR', nullable: true })
  countryCode!: string | null;

  @ApiProperty({ example: 'São Paulo', nullable: true })
  city!: string | null;

  @ApiProperty({
    example: 'Quem gosta de romances e quer conversar sobre eles',
    nullable: true,
  })
  audience!: string | null;

  @ApiProperty({ enum: AgeRange, enumName: 'AgeRange', example: AgeRange.ALL })
  ageRange!: string;

  @ApiProperty({
    enum: ClubFormat,
    enumName: 'ClubFormat',
    example: ClubFormat.ONLINE,
    nullable: true,
  })
  format!: string | null;

  @ApiProperty({
    enum: MeetingCadence,
    enumName: 'MeetingCadence',
    example: MeetingCadence.MONTHLY,
    nullable: true,
  })
  meetingCadence!: string | null;

  @ApiProperty({ example: 'America/Sao_Paulo', nullable: true })
  timeZone!: string | null;

  @ApiProperty({
    enum: ClubVisibility,
    enumName: 'ClubVisibility',
    example: ClubVisibility.PUBLIC,
    nullable: true,
  })
  visibility!: string | null;

  @ApiProperty({
    enum: JoinPolicy,
    enumName: 'JoinPolicy',
    example: JoinPolicy.OPEN,
    nullable: true,
  })
  joinPolicy!: string | null;

  @ApiProperty({ example: 30, nullable: true })
  memberLimit!: number | null;

  @ApiProperty({
    example: 'Respeite as opiniões e evite spoilers fora da reunião.',
    nullable: true,
  })
  rules!: string | null;

  @ApiProperty({
    enum: AccessModel,
    enumName: 'AccessModel',
    example: AccessModel.FREE,
  })
  accessModel!: string;

  @ApiProperty({ example: 1 })
  memberCount!: number;

  @ApiProperty({
    enum: ClubStatus,
    enumName: 'ClubStatus',
    example: ClubStatus.DRAFT,
  })
  status!: string;

  @ApiProperty({
    enum: ClubStep,
    enumName: 'ClubStep',
    example: ClubStep.AUDIENCE,
  })
  furthestStep!: string;

  @ApiProperty({
    example: '2026-12-14T15:00:00.000Z',
    format: 'date-time',
    nullable: true,
  })
  publishedAt!: string | null;

  @ApiProperty({ example: '2026-12-14T14:30:00.000Z', format: 'date-time' })
  createdAt!: string;

  @ApiProperty({ example: '2026-12-14T14:45:00.000Z', format: 'date-time' })
  updatedAt!: string;
}

/** The address the name asked for was taken or reserved; `suggestion` is a free one. */
export class SlugConflictResponse {
  @ApiProperty({ example: 'leitores-de-domingo' })
  slug!: string;

  @ApiProperty({ example: 'leitores-de-domingo-sao-paulo' })
  suggestion!: string;
}

export class ClubDraftSaveResponse {
  @ApiProperty({ type: ClubViewResponse })
  draft!: ClubViewResponse;

  @ApiProperty({ type: SlugConflictResponse, nullable: true })
  slugConflict!: SlugConflictResponse | null;
}

export class PublishClubResponse {
  @ApiProperty({ example: 'leitores-de-domingo' })
  slug!: string;
}

export class ClubCoverResponse {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000031',
    format: 'uuid',
  })
  coverMediaId!: string;

  @ApiProperty({
    example:
      'http://localhost:9000/literaclubs-media/club-covers/5a1b7c10-0000-4000-8000-000000000031.webp',
  })
  coverUrl!: string;
}

export class SlugAvailabilityResponse {
  @ApiProperty({ example: 'leitores-de-domingo' })
  slug!: string;

  @ApiProperty({ example: false })
  available!: boolean;

  @ApiProperty({ example: 'leitores-de-domingo-2', nullable: true })
  suggestion!: string | null;
}
