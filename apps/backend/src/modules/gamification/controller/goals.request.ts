import { ApiProperty } from '@nestjs/swagger';
import { GOAL_TARGET_MAX, GOAL_TARGET_MIN } from '@literaclubs/gamification';

export class SetReadingGoalBody {
  @ApiProperty({
    example: 24,
    minimum: GOAL_TARGET_MIN,
    maximum: GOAL_TARGET_MAX,
  })
  targetBooks!: number;
}

export class SetGoalsEnabledBody {
  @ApiProperty({ example: false })
  goalsEnabled!: boolean;
}
