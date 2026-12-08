import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  GOAL_TARGET_MAX,
  GOAL_TARGET_MIN,
  GOAL_YEAR_MIN,
  type ReadingGoalProgressDTO,
} from '@literaclubs/gamification';

export class ReadingGoalProgressResponse implements ReadingGoalProgressDTO {
  @ApiProperty({ example: 2026, minimum: GOAL_YEAR_MIN })
  year!: number;

  @ApiProperty({ example: true })
  enabled!: boolean;

  @ApiPropertyOptional({
    example: 24,
    minimum: GOAL_TARGET_MIN,
    maximum: GOAL_TARGET_MAX,
  })
  target?: number;

  @ApiProperty({ example: 14 })
  finished!: number;

  @ApiProperty({ example: false })
  reached!: boolean;
}
