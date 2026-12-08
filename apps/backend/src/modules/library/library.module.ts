import { Module } from '@nestjs/common';
import { DbModule } from '../../db/db.module';
import { LibraryController } from './controller/library.controller';
import { LibraryItemPrisma } from './provider/library-item.prisma';

@Module({
  imports: [DbModule],
  controllers: [LibraryController],
  providers: [LibraryItemPrisma],
  exports: [LibraryItemPrisma],
})
export class LibraryModule {}
