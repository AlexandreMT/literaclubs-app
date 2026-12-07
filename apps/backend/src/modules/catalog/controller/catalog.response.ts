import { ApiProperty } from '@nestjs/swagger';

export class CatalogExampleResponse {
  @ApiProperty({ example: 'catalog' })
  module!: string;

  @ApiProperty({ example: 'catalog endpoint is working' })
  message!: string;
}
