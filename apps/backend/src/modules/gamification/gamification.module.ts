import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { GamificationController } from './controller/gamification.controller';
import { GamificationPrisma } from './provider/gamification.prisma';

@Module({
  imports: [DbModule],
  controllers: [GamificationController],
  providers: [GamificationPrisma],
  exports: [GamificationPrisma],
})
export class GamificationModule {}
