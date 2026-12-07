import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { CatalogController } from './controller/catalog.controller';
import { AuthorPrisma } from './provider/author.prisma';
import { EditionPrisma } from './provider/edition.prisma';
import { WorkPrisma } from './provider/work.prisma';

@Module({
  imports: [DbModule],
  controllers: [CatalogController],
  providers: [WorkPrisma, EditionPrisma, AuthorPrisma],
  exports: [WorkPrisma, EditionPrisma, AuthorPrisma],
})
export class CatalogModule {}
