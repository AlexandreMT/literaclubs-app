import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  type CatalogSearchDTO,
  type CatalogSearchRowDTO,
  EditionFormat,
  type EditionSummaryDTO,
  ExternalProvider,
  type GenreDTO,
} from '@literaclubs/catalog';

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

export class ExternalRefResponse {
  @ApiProperty({ enum: ExternalProvider, enumName: 'ExternalProvider' })
  provider!: ExternalProvider;

  @ApiProperty({ example: 'OL8265063M' })
  externalId!: string;
}

export class CatalogSearchRowResponse implements CatalogSearchRowDTO {
  @ApiProperty({
    enum: ['catalog', 'external'],
    description:
      'catalog: a work the catalog holds; external: only the source knows it',
  })
  origin!: 'catalog' | 'external';

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Present on catalog rows',
  })
  workId?: string;

  @ApiPropertyOptional({
    type: ExternalRefResponse,
    description: 'Present on external rows; send it to POST /catalog/imports',
  })
  external?: ExternalRefResponse;

  @ApiProperty({ example: 'Dom Casmurro' })
  title!: string;

  @ApiProperty({ type: [String], example: ['Machado de Assis'] })
  authors!: string[];

  @ApiPropertyOptional({ example: 2019 })
  year?: number;

  @ApiPropertyOptional({ example: 'https://covers.example/dom-casmurro.jpg' })
  coverUrl?: string;

  @ApiPropertyOptional({ example: 256 })
  pageCount?: number;

  @ApiProperty({ example: false })
  unreviewed!: boolean;
}

export class CatalogSearchResponse implements CatalogSearchDTO {
  @ApiProperty({ type: [CatalogSearchRowResponse] })
  rows!: CatalogSearchRowResponse[];

  @ApiProperty({
    example: false,
    description:
      'True when the external source failed and only catalog rows are shown',
  })
  externalUnavailable!: boolean;
}

export class GenreResponse implements GenreDTO {
  @ApiProperty({
    example: '6e1a7b20-0000-4000-8000-000000000002',
    format: 'uuid',
  })
  id!: string;

  @ApiProperty({
    example: 'romance',
    description: 'Stable identifier of the genre, the same in every locale',
  })
  key!: string;

  @ApiProperty({
    example: 'Romance',
    description:
      'The genre name in the resolved request locale (falling back to en then pt-BR)',
  })
  name!: string;
}
