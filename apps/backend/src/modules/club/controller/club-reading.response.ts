import { ApiProperty } from '@nestjs/swagger';
import {
  ClubReadingMaterialKind,
  ClubReadingStageStatus,
  ClubReadingState,
  ClubReadingVideoRole,
} from '@literaclubs/club';
import { EmbeddedVideoResponse } from './club.response';

export class StartClubReadingResponse {
  @ApiProperty({ example: 'dom-casmurro' })
  slug!: string;
}

export class SaveClubReadingStageResponse {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000051',
    format: 'uuid',
  })
  stageId!: string;
}

export class AddClubReadingMaterialResponse {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000061',
    format: 'uuid',
  })
  materialId!: string;
}

export class ClubReadingMaterialDownloadResponse {
  @ApiProperty({
    example:
      'http://localhost:9000/literaclubs-private/club-reading-material/5a1b7c10-0000-4000-8000-000000000071.pdf?X-Amz-Expires=300',
    description:
      'The link of a link material, or a short-lived signed download of a file',
  })
  url!: string;
}

export class ClubReadingBookResponse {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000041',
    format: 'uuid',
  })
  workId!: string;

  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000042',
    format: 'uuid',
    nullable: true,
  })
  editionId!: string | null;

  @ApiProperty({ example: 'Dom Casmurro' })
  title!: string;

  @ApiProperty({ example: ['Machado de Assis'], type: [String] })
  authors!: string[];

  @ApiProperty({
    example: 'https://covers.openlibrary.org/b/id/123-L.jpg',
    nullable: true,
  })
  coverUrl!: string | null;

  @ApiProperty({ example: 368, nullable: true })
  totalPages!: number | null;
}

export class ClubReadingMaterialFileResponse {
  @ApiProperty({ example: 'application/pdf' })
  mimeType!: string;

  @ApiProperty({ example: 245760 })
  byteSize!: number;
}

export class ClubReadingMaterialAuthorResponse {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000081',
    format: 'uuid',
  })
  id!: string;

  @ApiProperty({
    example: 'Ana Souza',
    nullable: true,
    description: 'null when the account is no longer in the directory',
  })
  name!: string | null;
}

export class ClubReadingMaterialViewResponse {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000061',
    format: 'uuid',
  })
  id!: string;

  @ApiProperty({
    enum: ClubReadingMaterialKind,
    enumName: 'ClubReadingMaterialKind',
    example: ClubReadingMaterialKind.File,
  })
  kind!: ClubReadingMaterialKind;

  @ApiProperty({ example: 'Guia de leitura' })
  title!: string;

  @ApiProperty({ example: 'Perguntas para a discussão', nullable: true })
  description!: string | null;

  @ApiProperty({
    example: 'https://example.com/guia',
    nullable: true,
    description: 'Set for a link material',
  })
  url!: string | null;

  @ApiProperty({
    type: ClubReadingMaterialFileResponse,
    nullable: true,
    description:
      'Type and size of a file; null for a link or a file no longer stored',
  })
  file!: ClubReadingMaterialFileResponse | null;

  @ApiProperty({
    enum: ClubReadingVideoRole,
    enumName: 'ClubReadingVideoRole',
    example: ClubReadingVideoRole.Support,
    nullable: true,
    description: 'Set for a video material',
  })
  videoRole!: ClubReadingVideoRole | null;

  @ApiProperty({
    type: EmbeddedVideoResponse,
    nullable: true,
    description: 'Parsed embedded video data; null for files and links',
  })
  video!: EmbeddedVideoResponse | null;

  @ApiProperty({ type: ClubReadingMaterialAuthorResponse })
  addedBy!: ClubReadingMaterialAuthorResponse;

  @ApiProperty({
    example: '2026-12-28',
    format: 'date',
    nullable: true,
    description:
      'Club-zone day a stage material opens to members; set only for managers while its stage has not started',
  })
  availableOn!: string | null;

  @ApiProperty({ example: '2026-12-16T14:30:00.000Z', format: 'date-time' })
  createdAt!: string;
}

export class ClubReadingDiscussionLocalResponse {
  @ApiProperty({ example: '2026-12-27', format: 'date' })
  date!: string;

  @ApiProperty({ example: '20:00' })
  time!: string;
}

export class ClubReadingStageViewResponse {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000051',
    format: 'uuid',
  })
  id!: string;

  @ApiProperty({ example: 1 })
  position!: number;

  @ApiProperty({ example: 1 })
  pageFrom!: number;

  @ApiProperty({ example: 120 })
  pageTo!: number;

  @ApiProperty({ example: 1, nullable: true })
  chapterFrom!: number | null;

  @ApiProperty({ example: 9, nullable: true })
  chapterTo!: number | null;

  @ApiProperty({ example: '2026-12-27T23:00:00.000Z', format: 'date-time' })
  discussionAt!: string;

  @ApiProperty({ type: ClubReadingDiscussionLocalResponse })
  discussionLocal!: ClubReadingDiscussionLocalResponse;

  @ApiProperty({ example: '2026-12-20', format: 'date' })
  startsOn!: string;

  @ApiProperty({ example: '2026-12-20', format: 'date' })
  commentsOpenOn!: string;

  @ApiProperty({
    enum: ClubReadingStageStatus,
    enumName: 'ClubReadingStageStatus',
    example: ClubReadingStageStatus.Current,
  })
  status!: ClubReadingStageStatus;

  @ApiProperty({
    example: 2,
    description: 'How many materials the viewer sees in this stage',
  })
  materialCount!: number;

  @ApiProperty({
    type: [ClubReadingMaterialViewResponse],
    nullable: true,
    description:
      'null for anyone but an active member; empty for a member while the stage has not started',
  })
  materials!: ClubReadingMaterialViewResponse[] | null;
}

/** A reading as its page shows it to the viewer. */
export class ClubReadingViewResponse {
  @ApiProperty({
    example: '5a1b7c10-0000-4000-8000-000000000091',
    format: 'uuid',
  })
  id!: string;

  @ApiProperty({ example: 'dom-casmurro' })
  slug!: string;

  @ApiProperty({ example: 'leitores-de-domingo' })
  clubSlug!: string;

  @ApiProperty({
    enum: ClubReadingState,
    enumName: 'ClubReadingState',
    example: ClubReadingState.InProgress,
  })
  state!: ClubReadingState;

  @ApiProperty({ type: ClubReadingBookResponse })
  book!: ClubReadingBookResponse;

  @ApiProperty({ example: '2026-12-20', format: 'date' })
  startsOn!: string;

  @ApiProperty({
    example: '2027-01-17',
    format: 'date',
    description: 'The last discussion club-zone day',
  })
  endsOn!: string;

  @ApiProperty({
    example: '2027-01-18T12:00:00.000Z',
    format: 'date-time',
    nullable: true,
  })
  concludedAt!: string | null;

  @ApiProperty({ example: 'America/Sao_Paulo' })
  timeZone!: string;

  @ApiProperty({ example: 'weekly', nullable: true })
  meetingCadence!: string | null;

  @ApiProperty({ example: 1, nullable: true })
  currentStagePosition!: number | null;

  @ApiProperty({
    example: '2026-12-27T23:00:00.000Z',
    format: 'date-time',
    nullable: true,
  })
  nextDiscussionAt!: string | null;

  @ApiProperty({ type: [ClubReadingStageViewResponse] })
  stages!: ClubReadingStageViewResponse[];

  @ApiProperty({
    type: [ClubReadingMaterialViewResponse],
    nullable: true,
    description: 'null for anyone but an active member',
  })
  wholeReadingMaterials!: ClubReadingMaterialViewResponse[] | null;

  @ApiProperty({ example: false })
  canManage!: boolean;

  @ApiProperty({ example: false })
  canChangeBook!: boolean;

  @ApiProperty({ example: false })
  canRemove!: boolean;

  @ApiProperty({
    example: '2026-12-16T14:03:21.512Z',
    format: 'date-time',
    description:
      'The reading version: stage saves and removals and book changes send it back as expectedUpdatedAt',
  })
  updatedAt!: string;
}

export class ClubReadingCurrentStageResponse {
  @ApiProperty({ example: 1 })
  position!: number;

  @ApiProperty({ example: 1 })
  pageFrom!: number;

  @ApiProperty({ example: 120 })
  pageTo!: number;

  @ApiProperty({ example: 1, nullable: true })
  chapterFrom!: number | null;

  @ApiProperty({ example: 9, nullable: true })
  chapterTo!: number | null;
}

export class ClubReadingSummaryResponse {
  @ApiProperty({ example: 'dom-casmurro' })
  slug!: string;

  @ApiProperty({
    enum: ClubReadingState,
    enumName: 'ClubReadingState',
    example: ClubReadingState.InProgress,
  })
  state!: ClubReadingState;

  @ApiProperty({ type: ClubReadingBookResponse })
  book!: ClubReadingBookResponse;

  @ApiProperty({ example: 3 })
  stageCount!: number;

  @ApiProperty({
    type: ClubReadingCurrentStageResponse,
    description:
      'Stage 1 while scheduled, the last stage while awaiting conclusion',
  })
  currentStage!: ClubReadingCurrentStageResponse;

  @ApiProperty({
    example: '2026-12-27T23:00:00.000Z',
    format: 'date-time',
    nullable: true,
  })
  nextDiscussionAt!: string | null;

  @ApiProperty({ example: '2026-12-20', format: 'date' })
  startsOn!: string;
}

/** The club's readings not yet concluded, soonest discussion first. */
export class CurrentClubReadingsResponse {
  @ApiProperty({ example: false })
  canManage!: boolean;

  @ApiProperty({ type: [ClubReadingSummaryResponse] })
  readings!: ClubReadingSummaryResponse[];
}
