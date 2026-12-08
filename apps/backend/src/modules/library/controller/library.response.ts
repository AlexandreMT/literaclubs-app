import { ApiProperty } from '@nestjs/swagger';

export class LibraryExampleResponse {
  @ApiProperty({ example: 'library' })
  module!: string;

  @ApiProperty({ example: 'library endpoint is working' })
  message!: string;
}
