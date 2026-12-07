import { ApiProperty } from '@nestjs/swagger';
import {
  EXTERNAL_ID_MAX_LENGTH,
  ExternalProvider,
  WORK_TITLE_MAX_LENGTH,
} from '@literaclubs/catalog';

export class ImportIsbnBody {
  @ApiProperty({ example: '9788535902778' })
  isbn!: string;
}

export class ImportCandidateBody {
  @ApiProperty({
    enum: ExternalProvider,
    enumName: 'ExternalProvider',
    example: ExternalProvider.OPEN_LIBRARY,
  })
  provider!: ExternalProvider;

  @ApiProperty({ example: 'OL8265063M', maxLength: EXTERNAL_ID_MAX_LENGTH })
  externalId!: string;
}

export class AddManualBookBody {
  @ApiProperty({ example: 'Dom Casmurro', maxLength: WORK_TITLE_MAX_LENGTH })
  title!: string;

  @ApiProperty({
    example: ['Machado de Assis'],
    type: [String],
  })
  authors!: string[];

  @ApiProperty({ example: 256, required: false })
  pageCount?: number;

  @ApiProperty({ example: '9788535902778', required: false })
  isbn?: string;
}

export class CatalogSearchQueryParams {
  @ApiProperty({
    example: 'dom casmurro',
    description:
      'A title, an author or an ISBN (hyphens allowed); at least 3 characters',
  })
  q!: string;
}
