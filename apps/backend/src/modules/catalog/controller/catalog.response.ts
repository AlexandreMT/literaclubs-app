import { ApiProperty } from '@nestjs/swagger';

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
