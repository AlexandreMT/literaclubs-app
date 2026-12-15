import { Module, OnModuleInit } from '@nestjs/common';
import { GENRE_DEFAULT_LOCALE } from '@literaclubs/catalog';
import { ClubViewAssembler } from '@literaclubs/club';
import { DbModule } from '../../db/db.module';
import {
  type MailTemplateCopy,
  MailTemplateRegistry,
  NotificationModule,
} from '../notification';
import { CatalogModule, GenresByIdsPrisma } from '../catalog';
import { ImageUrlsPrisma, MediaModule } from '../media';
import { ClubDraftsController } from './controller/club-drafts.controller';
import { ClubPublicController } from './controller/club-public.controller';
import { ClubPrisma } from './provider/club.prisma';
import {
  ClubBySlugPrisma,
  OpenClubDraftPrisma,
} from './provider/club-read.prisma';
import clubMailSamples from './mail-samples.json';
import clubMailTemplates from './messages/pt-BR.json';
import { MembershipPrisma } from './provider/membership.prisma';

@Module({
  imports: [DbModule, CatalogModule, MediaModule, NotificationModule],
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
export class ClubModule implements OnModuleInit {
  constructor(private readonly mailTemplates: MailTemplateRegistry) {}

  onModuleInit(): void {
    // JSON imports widen `tone` to string; the registry's type is the contract.
    this.mailTemplates.register(
      clubMailTemplates as Record<string, MailTemplateCopy>,
      clubMailSamples,
    );
  }
}
