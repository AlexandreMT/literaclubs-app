import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { ClubController } from './controller/club.controller';
import { ClubPrisma } from './provider/club.prisma';

@Module({
  imports: [DbModule],
  controllers: [ClubController],
  providers: [ClubPrisma],
  exports: [ClubPrisma],
})
export class ClubModule {}
