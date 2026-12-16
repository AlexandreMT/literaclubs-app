import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { CatalogModule } from '../catalog';
import { LibraryBooksController } from './controller/library-books.controller';
import { LibraryQuotesController } from './controller/library-quotes.controller';
import { LibraryReadingsController } from './controller/library-readings.controller';
import { LibraryItemPrisma } from './provider/library-item.prisma';
import {
  BookPagePrisma,
  FinishedReadingsCountPrisma,
  LibraryBooksPrisma,
  LibraryShelvesPrisma,
  OwnedWorksPrisma,
  ShelfStatusPrisma,
} from './provider/library-read.prisma';
import { QuotePrisma } from './provider/quote.prisma';

@Module({
  imports: [DbModule, CatalogModule],
  controllers: [
    LibraryBooksController,
    LibraryReadingsController,
    LibraryQuotesController,
  ],
  providers: [
    LibraryItemPrisma,
    QuotePrisma,
    LibraryShelvesPrisma,
    LibraryBooksPrisma,
    BookPagePrisma,
    OwnedWorksPrisma,
    ShelfStatusPrisma,
    FinishedReadingsCountPrisma,
  ],
  exports: [OwnedWorksPrisma, FinishedReadingsCountPrisma],
})
export class LibraryModule {}
