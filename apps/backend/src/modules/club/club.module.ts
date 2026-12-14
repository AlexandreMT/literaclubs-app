import { Module } from '@nestjs/common';
import { GENRE_DEFAULT_LOCALE } from '@literaclubs/catalog';
import { ClubViewAssembler } from '@literaclubs/club';
import { DbModule } from '../../db/db.module';
import { CatalogModule, GenresByIdsPrisma } from '../catalog';
import { ImageUrlsPrisma, MediaModule } from '../media';
import { ClubDraftsController } from './controller/club-drafts.controller';
import { ClubPublicController } from './controller/club-public.controller';
import { ClubPrisma } from './provider/club.prisma';
import {
  ClubBySlugPrisma,
  OpenClubDraftPrisma,
} from './provider/club-read.prisma';
import { MembershipPrisma } from './provider/membership.prisma';

@Module({
  imports: [DbModule, CatalogModule, MediaModule],
  // Order matters: the drafts controller's static paths must be registered before `/clubs/:slug`.
  controllers: [ClubDraftsController, ClubPublicController],
  providers: [
    ClubPrisma,
    MembershipPrisma,
    ClubBySlugPrisma,
    OpenClubDraftPrisma,
    {
      provide: ClubViewAssembler,
      useFactory: (genres: GenresByIdsPrisma, images: ImageUrlsPrisma) =>
        new ClubViewAssembler(genres, images, GENRE_DEFAULT_LOCALE),
      inject: [GenresByIdsPrisma, ImageUrlsPrisma],
    },
  ],
  exports: [
    ClubPrisma,
    MembershipPrisma,
    ClubBySlugPrisma,
    OpenClubDraftPrisma,
  ],
})
export class ClubModule {}
