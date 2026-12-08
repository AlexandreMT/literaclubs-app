import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { CatalogModule } from '../catalog';
import { LibraryBooksController } from './controller/library-books.controller';
import { LibraryReadingsController } from './controller/library-readings.controller';
import { LibraryItemPrisma } from './provider/library-item.prisma';
import {
  BookPagePrisma,
  FinishedReadingsCountPrisma,
  LibraryBooksPrisma,
  LibraryShelvesPrisma,
  OwnedWorksPrisma,
} from './provider/library-read.prisma';

@Module({
  imports: [DbModule, CatalogModule],
  controllers: [LibraryBooksController, LibraryReadingsController],
  providers: [
    LibraryItemPrisma,
    LibraryShelvesPrisma,
    LibraryBooksPrisma,
    BookPagePrisma,
    OwnedWorksPrisma,
    FinishedReadingsCountPrisma,
  ],
  exports: [OwnedWorksPrisma, FinishedReadingsCountPrisma],
})
export class LibraryModule {}
