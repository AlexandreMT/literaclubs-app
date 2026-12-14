import { ApiProperty } from '@nestjs/swagger';

export class ClubExampleResponse {
  @ApiProperty({ example: 'club' })
  module!: string;

  @ApiProperty({ example: 'club endpoint is working' })
  message!: string;
}
