import { ApiProperty } from '@nestjs/swagger';

export class GamificationExampleResponse {
  @ApiProperty({ example: 'gamification' })
  module!: string;

  @ApiProperty({ example: 'gamification endpoint is working' })
  message!: string;
}
