import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { ClubController } from './controller/club.controller';
import { ClubPrisma } from './provider/club.prisma';
import {
  ClubBySlugPrisma,
  OpenClubDraftPrisma,
} from './provider/club-read.prisma';
import { MembershipPrisma } from './provider/membership.prisma';

@Module({
  imports: [DbModule],
  controllers: [ClubController],
  providers: [
    ClubPrisma,
    MembershipPrisma,
    ClubBySlugPrisma,
    OpenClubDraftPrisma,
  ],
  exports: [
    ClubPrisma,
    MembershipPrisma,
    ClubBySlugPrisma,
    OpenClubDraftPrisma,
  ],
})
export class ClubModule {}
