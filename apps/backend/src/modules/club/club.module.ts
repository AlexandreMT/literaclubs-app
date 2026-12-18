import { Module, OnModuleInit } from '@nestjs/common';
import { GENRE_DEFAULT_LOCALE } from '@literaclubs/catalog';
import {
  ClubReadingAccess,
  ClubReadingViewAssembler,
  ClubViewAssembler,
} from '@literaclubs/club';
import { DbModule } from '../../db/db.module';
import {
  type LocalizedMailTemplates,
  MailTemplateRegistry,
  NotificationModule,
} from '../notification';
import { AccountDirectoryPrisma, AccountModule } from '../account';
import {
  CatalogModule,
  GenresByIdsPrisma,
  WorkEditionsPrisma,
  WorkSummariesPrisma,
} from '../catalog';
import { DocumentInfoPrisma, ImageUrlsPrisma, MediaModule } from '../media';
import { ClubDraftsController } from './controller/club-drafts.controller';
import { ClubPublicController } from './controller/club-public.controller';
import { ClubReadingsController } from './controller/club-readings.controller';
import { ClubPrisma } from './provider/club.prisma';
import { ClubReadingPrisma } from './provider/club-reading.prisma';
import {
  ClubReadingBySlugPrisma,
  CurrentClubReadingsPrisma,
} from './provider/club-reading-read.prisma';
import {
  ClubBySlugPrisma,
  OpenClubDraftPrisma,
} from './provider/club-read.prisma';
import clubMailSamples from './mail-samples.json';
import clubMailTemplatesEn from './messages/en.json';
import clubMailTemplatesEs from './messages/es.json';
import clubMailTemplatesPtBr from './messages/pt-BR.json';
import { MembershipPrisma } from './provider/membership.prisma';

@Module({
  imports: [
    DbModule,
    AccountModule,
    CatalogModule,
    MediaModule,
    NotificationModule,
  ],
  // Order matters: the drafts controller's static paths must be registered before `/clubs/:slug`.
  controllers: [
    ClubDraftsController,
    ClubPublicController,
    ClubReadingsController,
  ],
  providers: [
    ClubPrisma,
    MembershipPrisma,
    ClubBySlugPrisma,
    OpenClubDraftPrisma,
    ClubReadingPrisma,
    ClubReadingBySlugPrisma,
    CurrentClubReadingsPrisma,
    {
      provide: ClubReadingAccess,
      useFactory: (clubs: ClubBySlugPrisma, memberships: MembershipPrisma) =>
        new ClubReadingAccess(clubs, memberships),
      inject: [ClubBySlugPrisma, MembershipPrisma],
    },
    {
      provide: ClubReadingViewAssembler,
      useFactory: (
        works: WorkSummariesPrisma,
        editions: WorkEditionsPrisma,
        documents: DocumentInfoPrisma,
        accounts: AccountDirectoryPrisma,
      ) => new ClubReadingViewAssembler(works, editions, documents, accounts),
      inject: [
        WorkSummariesPrisma,
        WorkEditionsPrisma,
        DocumentInfoPrisma,
        AccountDirectoryPrisma,
      ],
    },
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
      {
        'pt-BR': clubMailTemplatesPtBr,
        en: clubMailTemplatesEn,
        es: clubMailTemplatesEs,
      } as LocalizedMailTemplates,
      clubMailSamples,
    );
  }
}
