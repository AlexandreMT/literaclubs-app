import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { LibraryModule } from '../library';
import { GoalsController } from './controller/goals.controller';
import { GAMIFICATION_CLOCK } from './provider/gamification-clock.provider';
import { GoalSettingsPrisma } from './provider/goal-settings.prisma';
import { ReadingGoalPrisma } from './provider/reading-goal.prisma';

export {
  GAMIFICATION_CLOCK,
  type GamificationClock,
} from './provider/gamification-clock.provider';

@Module({
  imports: [DbModule, LibraryModule],
  controllers: [GoalsController],
  providers: [
    ReadingGoalPrisma,
    GoalSettingsPrisma,
    { provide: GAMIFICATION_CLOCK, useValue: (): Date => new Date() },
  ],
})
export class GamificationModule {}
