import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { CatalogController } from './controller/catalog.controller';
import { AuthorPrisma } from './provider/author.prisma';
import { BrasilApiBookMetadata } from './provider/brasil-api-book-metadata.provider';
import { CachedBookMetadata } from './provider/cached-book-metadata.provider';
import { CatalogSearchPrisma } from './provider/catalog-search.prisma';
import { ChainedBookMetadata } from './provider/chained-book-metadata.provider';
import {
  WorkEditionsPrisma,
  WorkSummariesPrisma,
} from './provider/catalog-read.prisma';
import { EditionPrisma } from './provider/edition.prisma';
import {
  GenresByIdsPrisma,
  SearchGenresPrisma,
} from './provider/genre-read.prisma';
import { OpenLibraryBookMetadata } from './provider/open-library-book-metadata.provider';
import { WorkPrisma } from './provider/work.prisma';

@Module({
  imports: [DbModule],
  controllers: [CatalogController],
  providers: [
    WorkPrisma,
    EditionPrisma,
    AuthorPrisma,
    OpenLibraryBookMetadata,
    BrasilApiBookMetadata,
    ChainedBookMetadata,
    CachedBookMetadata,
    CatalogSearchPrisma,
    WorkSummariesPrisma,
    WorkEditionsPrisma,
    SearchGenresPrisma,
    GenresByIdsPrisma,
  ],
  exports: [WorkSummariesPrisma, WorkEditionsPrisma, GenresByIdsPrisma],
})
export class CatalogModule {}
