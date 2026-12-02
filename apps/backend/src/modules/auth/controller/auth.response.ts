import { ApiProperty } from '@nestjs/swagger';

export class AuthExampleResponse {
  @ApiProperty({ example: 'auth' })
  module!: string;

  @ApiProperty({ example: 'auth endpoint is working' })
  message!: string;
}
