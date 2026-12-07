import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { EditionFormat, type EditionSummaryDTO } from '@literaclubs/catalog';

export class ImportedBookResponse {
  @ApiProperty({
    example: '0b7c1e2a-5f3d-4a8e-9c61-2d4f8e7a1b90',
    format: 'uuid',
  })
  workId!: string;

  @ApiProperty({
    example: '5d2f8e7a-1b90-4c61-8a3d-0b7c1e2a5f3d',
    format: 'uuid',
  })
  editionId!: string;

  @ApiProperty({
    example: true,
    description: 'False when the catalog already held the edition',
  })
  created!: boolean;
}

export class EditionSummaryResponse implements EditionSummaryDTO {
  @ApiProperty({
    example: '5d2f8e7a-1b90-4c61-8a3d-0b7c1e2a5f3d',
    format: 'uuid',
  })
  editionId!: string;

  @ApiProperty({
    example: '0b7c1e2a-5f3d-4a8e-9c61-2d4f8e7a1b90',
    format: 'uuid',
  })
  workId!: string;

  @ApiProperty({ example: 'Dom Casmurro' })
  title!: string;

  @ApiPropertyOptional({ example: 'Edição comentada' })
  subtitle?: string;

  @ApiPropertyOptional({ example: '9788535902778' })
  isbn13?: string;

  @ApiPropertyOptional({ example: 'Companhia das Letras' })
  publisherName?: string;

  @ApiPropertyOptional({ example: 256 })
  pageCount?: number;

  @ApiProperty({ enum: EditionFormat, example: EditionFormat.PHYSICAL })
  format!: EditionFormat;

  @ApiPropertyOptional({
    example: 'pt',
    description: 'ISO 639-1 language code',
  })
  language?: string;

  @ApiPropertyOptional({
    example: '2019-03',
    description: 'Publication date as YYYY, YYYY-MM or YYYY-MM-DD',
  })
  publishedOn?: string;

  @ApiPropertyOptional({ example: 'https://covers.example/dom-casmurro.jpg' })
  coverUrl?: string;

  @ApiProperty({
    example: true,
    description: 'True for the work default edition',
  })
  isDefault!: boolean;

  @ApiProperty({
    example: true,
    description: 'True until a reviewer confirms the record',
  })
  unreviewed!: boolean;
}
